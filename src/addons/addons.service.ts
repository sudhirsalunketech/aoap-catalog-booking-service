import { Injectable } from '@nestjs/common';
import { AddonsRepo, S3Service, WinstonLogger } from '@aoap/aoap-data-layer';
import {
  SaveAddonDto,
  UpdateAddonDto,
  GetAddonsDto,
  AddonResponseDto,
  GetAddonsResponseDto,
  AddAddonToCartDto,
  AddAddonToCartResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  GetAddonDetailsDto,
  GetAddonDetailsResponseDto,
  RemoveAddonFromCartResponseDto,
  UpdateAddonCartDto,
  RemoveAddonFromCartDto,
} from '@aoap/aoap-data-layer';
import { AddonsAdminNotificationService } from './addons-admin-notification.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AddonsService {
  private readonly context = AddonsService.name;

  constructor(
    private readonly coreService: AddonsRepo,
    private readonly adminNotificationService: AddonsAdminNotificationService,
    private readonly s3Service: S3Service,
    private readonly logger: WinstonLogger,
  ) {}

  // ========== Admin CRUD ==========
  async createOrUpdate(
    dto: SaveAddonDto,
    actorStaffId: string,
  ): Promise<{ data: AddonResponseDto; action: 'created' | 'updated' }> {
    this.logger.log('Attempting to create or update add-on...', this.context, {
      productId: dto.productId,
      productCode: dto.productCode,
      actorStaffId,
    });

    const result = await this.coreService.createOrUpdate(dto, actorStaffId);
    this.adminNotificationService.notifyAddonChanged(
      result.action,
      result.data,
      actorStaffId,
    );

    this.logger.log(`Add-on ${result.action} successfully`, this.context, {
      productId: result.data.productId,
      productCode: result.data.productCode,
      actorStaffId,
    });

    return result;
  }

  async findAll(dto: GetAddonsDto): Promise<GetAddonsResponseDto> {
    this.logger.log('Attempting to fetch all add-ons...', this.context, dto);

    const result = await this.coreService.findAll(dto);

    this.logger.log('Add-ons fetched successfully', this.context, {
      total: result.total,
      page: result.page,
      limit: result.limit,
    });

    return result;
  }

  async findOne(id: number): Promise<AddonResponseDto> {
    this.logger.log('Attempting to fetch add-on by ID...', this.context, {
      productId: id,
    });

    const result = await this.coreService.findOne(id);

    this.logger.log('Add-on fetched successfully', this.context, {
      productId: result.productId,
      productCode: result.productCode,
    });

    return result;
  }

  async update(
    id: number,
    dto: UpdateAddonDto,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
    this.logger.log('Attempting to update add-on...', this.context, {
      productId: id,
      productCode: dto.productCode,
      actorStaffId,
    });

    const updated = await this.coreService.update(id, dto);
    this.adminNotificationService.notifyAddonChanged(
      'updated',
      updated,
      actorStaffId,
    );

    this.logger.log('Add-on updated successfully', this.context, {
      productId: updated.productId,
      productCode: updated.productCode,
      actorStaffId,
    });

    return updated;
  }

  async delete(id: number): Promise<{ deleted: boolean; message: string }> {
    this.logger.log('Attempting to soft delete add-on...', this.context, {
      productId: id,
    });

    const result = await this.coreService.delete(id);

    this.logger.log('Add-on deleted successfully', this.context, {
      productId: id,
      deleted: result.deleted,
    });

    return result;
  }

  async restore(
    id: number,
  ): Promise<{ message: string; data: AddonResponseDto }> {
    this.logger.log('Attempting to restore add-on...', this.context, {
      productId: id,
    });

    const result = await this.coreService.restore(id);

    this.logger.log('Add-on restored successfully', this.context, {
      productId: result.data.productId,
      productCode: result.data.productCode,
    });

    return result;
  }

  async publish(
    id: number,
    isPublished: number,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
    this.logger.log(
      'Attempting to update add-on publish status...',
      this.context,
      {
        productId: id,
        isPublished,
        actorStaffId,
      },
    );

    const updated = await this.coreService.publish(
      id,
      isPublished,
      actorStaffId,
    );
    this.adminNotificationService.notifyAddonChanged(
      'updated',
      updated,
      actorStaffId,
    );

    this.logger.log(
      'Add-on publish status updated successfully',
      this.context,
      {
        productId: updated.productId,
        isPublished: updated.isPublished,
        actorStaffId,
      },
    );

    return updated;
  }

  // ========== Image upload ==========
  async addProductImages(
    productId: number,
    files: Express.Multer.File[],
    actorStaffId: string,
  ) {
    this.logger.log('Attempting to add add-on images...', this.context, {
      productId,
      fileCount: files?.length,
      actorStaffId,
    });

    const uploadedUrls = await this.uploadFilesToS3(files);
    const result = await this.coreService.addAddonImages(
      productId,
      uploadedUrls,
      actorStaffId,
    );

    this.logger.log('Add-on images added successfully', this.context, {
      productId,
      totalImages: result.images.length,
      uploadedCount: uploadedUrls.length,
      actorStaffId,
    });

    return {
      success: true,
      message: 'Images uploaded successfully',
      totalImages: result.images.length,
      images: result.images,
    };
  }

  async deleteProductImages(
    productId: number,
    imageUrls: string[],
    actorStaffId: string,
  ) {
    this.logger.log('Attempting to delete add-on images...', this.context, {
      productId,
      imageCount: imageUrls.length,
      actorStaffId,
    });

    const result = await this.coreService.deleteAddonImages(
      productId,
      imageUrls,
      actorStaffId,
    );

    if (!result.success) {
      return result;
    }

    const bucket = process.env.AWS_S3_BUCKET;
    const deletedUrls = result.deletedUrls ?? [];

    await Promise.allSettled(
      deletedUrls.map(async (imageUrl) => {
        const key = imageUrl.split('.amazonaws.com/')[1];
        if (!key) {
          this.logger.warn('Invalid S3 URL format', this.context, { imageUrl });
          return;
        }

        await this.s3Service.deleteObject(key, bucket);
        this.logger.log('Deleted add-on image from S3', this.context, {
          productId,
          imageUrl,
        });
      }),
    );

    this.logger.log('Add-on images deleted successfully', this.context, {
      productId,
      deletedCount: result.deletedCount,
    });

    return {
      success: true,
      message: result.message,
      images: result.images,
      deletedCount: result.deletedCount,
      notFoundUrls: result.notFoundUrls,
    };
  }

  private async uploadFilesToS3(
    files: Express.Multer.File[],
  ): Promise<string[]> {
    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/addons/${uuidv4()}.${fileExtension}`;

        this.logger.log(
          'Attempting to upload add-on image file...',
          this.context,
          { file: uniqueKey },
        );
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log(
          'Uploaded add-on image file successfully',
          this.context,
          {
            file: fileUrl,
          },
        );

        uploadedUrls.push(fileUrl);
      }
    }

    return uploadedUrls;
  }

  // ========== Activities‑facing listing & details ==========
  async getActivitiesAddons(
    dto: GetActivitiesAddonsDto,
  ): Promise<GetActivitiesAddonsResponseDto> {
    return this.coreService.getActivitiesAddons(dto);
  }

  async getActivitiesAddonDetails(
    addonId: string,
    dto: GetAddonDetailsDto,
  ): Promise<GetAddonDetailsResponseDto> {
    return this.coreService.getActivitiesAddonDetails(addonId, dto);
  }

  // ========== Cart operations ==========
  async addAddonToCart(
    dto: AddAddonToCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    return this.coreService.addAddonToCart(dto);
  }

  async updateAddonInCart(
    cartItemId: string,
    dto: UpdateAddonCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    return this.coreService.updateAddonInCart(cartItemId, dto);
  }

  async removeAddonFromCart(
    dto: RemoveAddonFromCartDto,
  ): Promise<RemoveAddonFromCartResponseDto> {
    return this.coreService.removeAddonFromCart(dto);
  }
}
