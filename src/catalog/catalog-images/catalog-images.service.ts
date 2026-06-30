import {
  CatalogFeaturedImageItemDto,
  CatalogMediaCategory,
  CatalogProductMediaRepo,
  CatalogSleepingArrangementItemDto,
  ProductCatalogMedia,
  ProductCatalogRepo,
  S3Service,
  SaveCatalogImagesDto,
  StaffUser,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

export interface CatalogFeaturedImageResponse {
  mediaId: number;
  url: string;
  orderNumber: number;
  mediaType: string;
}

export interface CatalogSleepingArrangementResponse {
  mediaId: number;
  title: string;
  url: string;
  orderNumber: number;
}

export interface CatalogImagesDataResponse {
  productId: number;
  featuredImages: CatalogFeaturedImageResponse[];
  sleepingArrangements: CatalogSleepingArrangementResponse[];
  productImages: string[];
}

@Injectable()
export class CatalogImagesService {
  private readonly context = CatalogImagesService.name;

  constructor(
    private readonly mediaRepo: CatalogProductMediaRepo,
    private readonly productCatalogRepo: ProductCatalogRepo,
    private readonly s3: S3Service,
    private readonly logger: WinstonLogger,
    @InjectRepository(StaffUser, 'postgres')
    private readonly staffUserRepo: Repository<StaffUser>,
  ) {}

  async getByProductId(
    productId: number,
  ): Promise<{ success: boolean; data: CatalogImagesDataResponse }> {
    await this.ensureProductExists(productId);

    const mediaRows = await this.mediaRepo.findActiveByProductId(productId);
    const data = this.groupMediaResponse(productId, mediaRows);

    return { success: true, data };
  }

  async saveCatalogImages(
    dto: SaveCatalogImagesDto,
    actorStaffId: string,
  ): Promise<{
    success: boolean;
    message: string;
    data: CatalogImagesDataResponse;
  }> {
    const productId = Number(dto.productId);
    await this.ensureProductExists(productId);

    const actorName = await this.resolveStaffDisplayName(actorStaffId);
    const featuredImages = dto.featuredImages ?? [];
    const sleepingArrangements = dto.sleepingArrangements ?? [];
    const deletedMediaIds = dto.deletedMediaIds ?? [];

    if (deletedMediaIds.length > 0) {
      await this.mediaRepo.softDeleteMany(deletedMediaIds, actorName);
    }

    const keptMediaIds: number[] = [];

    for (let index = 0; index < featuredImages.length; index++) {
      const item = featuredImages[index];
      const mediaId = await this.upsertMediaItem({
        productId,
        mediaId: item.mediaId,
        url: item.url,
        mediaCategory: CatalogMediaCategory.FEATURED,
        orderNumber: item.orderNumber ?? index + 1,
        actorName,
      });
      keptMediaIds.push(mediaId);
    }

    for (let index = 0; index < sleepingArrangements.length; index++) {
      const item = sleepingArrangements[index];
      const mediaId = await this.upsertMediaItem({
        productId,
        mediaId: item.mediaId,
        url: item.url,
        mediaCategory: CatalogMediaCategory.SLEEPING_ARRANGEMENT,
        caption: item.title,
        orderNumber: item.orderNumber ?? index + 1,
        actorName,
      });
      keptMediaIds.push(mediaId);
    }

    await this.mediaRepo.softDeleteByProductAndCategories(
      productId,
      [
        CatalogMediaCategory.FEATURED,
        CatalogMediaCategory.SLEEPING_ARRANGEMENT,
      ],
      keptMediaIds,
      actorName,
    );

    const featuredUrls = featuredImages
      .map((item) => item.url)
      .filter((url) => url.trim() !== '');

    await this.productCatalogRepo.updateProductImages(
      productId,
      featuredUrls,
      actorName,
      new Date().toISOString(),
    );

    const mediaRows = await this.mediaRepo.findActiveByProductId(productId);
    const data = this.groupMediaResponse(productId, mediaRows);

    this.logger.log('Catalog images saved successfully', this.context, {
      productId,
      featuredCount: data.featuredImages.length,
      sleepingCount: data.sleepingArrangements.length,
      actorName,
    });

    return {
      success: true,
      message: 'Catalog images saved successfully',
      data,
    };
  }

  async uploadImages(files: Express.Multer.File[]) {
    this.logger.log('Uploading catalog images to S3', this.context, {
      fileCount: files?.length ?? 0,
    });

    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const parts = file.originalname?.split('.') ?? [];
        const extension = parts[parts.length - 1] || 'jpg';
        const key = `public/catalog/catalog-images/${uuidv4()}.${extension}`;
        const response = await this.s3.putObject(key, file.buffer);
        uploadedUrls.push(response.url);
      }
    }

    return {
      success: true,
      message: 'Images uploaded successfully',
      data: { uploadedUrls },
    };
  }

  async deleteMedia(
    mediaId: number,
    actorStaffId: string,
  ): Promise<{ success: boolean; message: string }> {
    const media = await this.mediaRepo.findById(mediaId);
    if (!media || !media.isActive) {
      throw new NotFoundException(`Media with ID ${mediaId} not found`);
    }

    const actorName = await this.resolveStaffDisplayName(actorStaffId);
    await this.mediaRepo.softDelete(mediaId, actorName);

    if (media.mediaCategory === CatalogMediaCategory.FEATURED) {
      const productId = media.product?.productId;
      if (productId) {
        const remaining = await this.mediaRepo.findActiveByProductId(productId);
        const featuredUrls = remaining
          .filter((row) => row.mediaCategory === CatalogMediaCategory.FEATURED)
          .sort((a, b) => a.orderNumber - b.orderNumber)
          .map((row) => row.url);

        await this.productCatalogRepo.updateProductImages(
          productId,
          featuredUrls,
          actorName,
          new Date().toISOString(),
        );
      }
    }

    return {
      success: true,
      message: 'Catalog image deleted successfully',
    };
  }

  private async upsertMediaItem(params: {
    productId: number;
    mediaId?: number;
    url: string;
    mediaCategory: CatalogMediaCategory;
    caption?: string;
    orderNumber: number;
    actorName: string;
  }): Promise<number> {
    const {
      productId,
      mediaId,
      url,
      mediaCategory,
      caption,
      orderNumber,
      actorName,
    } = params;

    if (mediaId) {
      const existing = await this.mediaRepo.findById(mediaId);
      if (
        !existing ||
        !existing.isActive ||
        existing.product?.productId !== productId
      ) {
        throw new BadRequestException(
          `Media ID ${mediaId} does not belong to product ${productId}`,
        );
      }

      await this.mediaRepo.update(mediaId, {
        url,
        mediaCategory,
        caption: caption ?? existing.caption,
        orderNumber,
        updatedBy: actorName,
        updatedAt: new Date(),
      });

      return mediaId;
    }

    const created = await this.mediaRepo.create({
      product: { productId } as any,
      url,
      mediaType: 'image',
      mediaCategory,
      caption: caption ?? undefined,
      orderNumber,
      isActive: true,
      createdBy: actorName,
      updatedBy: actorName,
    });

    return created.mediaId;
  }

  private groupMediaResponse(
    productId: number,
    mediaRows: ProductCatalogMedia[],
  ): CatalogImagesDataResponse {
    const featuredImages: CatalogFeaturedImageResponse[] = [];
    const sleepingArrangements: CatalogSleepingArrangementResponse[] = [];

    for (const row of mediaRows) {
      if (row.mediaCategory === CatalogMediaCategory.SLEEPING_ARRANGEMENT) {
        sleepingArrangements.push({
          mediaId: Number(row.mediaId),
          title: row.caption ?? '',
          url: row.url,
          orderNumber: row.orderNumber,
        });
      } else {
        featuredImages.push({
          mediaId: Number(row.mediaId),
          url: row.url,
          orderNumber: row.orderNumber,
          mediaType: row.mediaType,
        });
      }
    }

    return {
      productId,
      featuredImages,
      sleepingArrangements,
      productImages: featuredImages.map((item) => item.url),
    };
  }

  private async ensureProductExists(productId: number): Promise<void> {
    const product = await this.productCatalogRepo.findById(productId);
    if (!product) {
      throw new NotFoundException(`Product with ID ${productId} not found`);
    }
  }

  private async resolveStaffDisplayName(staffId?: string): Promise<string> {
    if (!staffId?.trim()) {
      return 'system';
    }

    const staffUser = await this.staffUserRepo.findOne({
      where: { staffId: staffId.trim() },
      select: ['firstName', 'lastName', 'email'],
    });

    if (staffUser) {
      const fullName = [staffUser.firstName, staffUser.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (fullName) return fullName;
      if (staffUser.email) return staffUser.email;
    }

    return staffId.trim();
  }
}
