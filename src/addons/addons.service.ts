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
  AddonAddUpdateImagesDto,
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
    const result = await this.coreService.createOrUpdate(dto, actorStaffId);
    this.adminNotificationService.notifyAddonChanged(
      result.action,
      result.data,
      actorStaffId,
    );
    return result;
  }

  async findAll(dto: GetAddonsDto): Promise<GetAddonsResponseDto> {
    return this.coreService.findAll(dto);
  }

  async findOne(id: number): Promise<AddonResponseDto> {
    return this.coreService.findOne(id);
  }

  async update(
    id: number,
    dto: UpdateAddonDto,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
    const updated = await this.coreService.update(id, dto);
    this.adminNotificationService.notifyAddonChanged(
      'updated',
      updated,
      actorStaffId,
    );
    return updated;
  }

  async delete(id: number): Promise<{ deleted: boolean; message: string }> {
    return this.coreService.delete(id);
  }

  async restore(
    id: number,
  ): Promise<{ message: string; data: AddonResponseDto }> {
    return this.coreService.restore(id);
  }

  async publish(
    id: number,
    isPublished: number,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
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
    return updated;
  }

  // ========== Image upload ==========
  async uploadImages(files: Express.Multer.File[]) {
    this.logger.log('Attempting to upload addon images...', this.context, {
      fileCount: files?.length,
    });

    const uploadedUrls = await this.uploadFilesToS3(files);

    this.logger.log('Addon images uploaded successfully', this.context, {
      uploadedUrls,
    });
    return {
      success: true,
      message: 'Images uploaded successfully',
      data: {
        uploadedUrls,
      },
    };
  }

  async uploadAndAppendImages(
    productId: number,
    files: Express.Multer.File[],
    updatedBy?: string,
  ) {
    const uploadedUrls = await this.uploadFilesToS3(files);
    return this.addAddonImages(productId, uploadedUrls, updatedBy);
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
          'Attempting to upload addon image file...',
          this.context,
          { file: uniqueKey },
        );
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded addon image successfully', this.context, {
          file: fileUrl,
        });

        uploadedUrls.push(fileUrl);
      }
    }

    return uploadedUrls;
  }

  async addAddonImages(
    productId: number,
    imageUrls: string[],
    updatedBy?: string,
  ) {
    this.logger.log('Adding addon images', this.context, {
      productId,
      imageUrls,
    });

    const result = await this.coreService.addAddonImages(
      productId,
      imageUrls,
      updatedBy,
    );

    return {
      success: true,
      message: 'Images uploaded successfully',
      totalImages: result.images.length,
      images: result.images,
    };
  }

  async updateAddonImages(dto: AddonAddUpdateImagesDto, updatedBy?: string) {
    this.logger.log('Updating addon images', this.context, { dto });

    const product = await this.coreService.findOne(dto.productId);
    const existingImages = product.images ?? [];
    const newImages = dto.images ?? [];
    const deletedImages = dto.deletedImages ?? [];

    let uniqueImages = [...new Set([...existingImages, ...newImages])];

    if (deletedImages.length > 0) {
      await Promise.allSettled(
        deletedImages.map(async (imageUrl) => {
          try {
            const key = imageUrl.split('.amazonaws.com/')[1];
            if (!key) {
              this.logger.warn('Invalid S3 URL format', this.context, {
                imageUrl,
              });
              return;
            }
            this.logger.log('Deleting addon image from S3...', this.context, {
              key,
            });
            await this.s3Service.deleteObject(key);
          } catch (error) {
            this.logger.log('Failed to delete addon image', this.context, {
              imageUrl,
              error: error.message,
            });
          }
        }),
      );

      const deletedSet = new Set(deletedImages);
      uniqueImages = uniqueImages.filter((url) => !deletedSet.has(url));
    }

    const result = await this.coreService.updateAddonImages(
      dto.productId,
      uniqueImages,
      updatedBy,
    );

    return {
      success: true,
      message: 'Addon images updated successfully',
      data: {
        images: result.images,
      },
    };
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
