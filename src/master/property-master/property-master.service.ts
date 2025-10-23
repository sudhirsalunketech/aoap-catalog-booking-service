import {
  CatalogPropertyMasterRepo,
  CreatePropertyMasterDto,
  S3Service,
  UpdatePropertyMasterDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PropertyMasterService {
  constructor(
    private catalogPropertyMaster: CatalogPropertyMasterRepo,
    private s3Service: S3Service,
  ) {}

  async createPropertyMaster(
    files: Express.Multer.File[],
    dto: CreatePropertyMasterDto,
  ) {
    const uploadedUrls: string[] = [];

    for (const file of files) {
      const uniqueKey = `public/catalog/property-master/${Date.now()}-${file.originalname}`;
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      const fileUrl = response.url;
      uploadedUrls.push(fileUrl);
    }

    dto.images = uploadedUrls;

    const result = await this.catalogPropertyMaster.createPropertyMaster(dto);
    return {
      success: true,
      message: 'Property master created successfully',
      data: result,
    };
  }

  async findAllPropertyMasters({
    search,
    page,
    limit,
  }: {
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const result = await this.catalogPropertyMaster.findAllPropertyMaster(
      search,
      page,
      limit,
    );
    return {
      success: true,
      message: 'Property master retrieved successfully',
      ...result,
    };
  }

  async updatePropertyMaster(
    id: number,
    files: Express.Multer.File[],
    dto: UpdatePropertyMasterDto,
  ) {
    // Handle new image uploads
    const uploadedUrls: string[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        // Handle S3 upload
        const uniqueKey = `public/catalog/property-master/${Date.now()}-${file.originalname}`;
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        uploadedUrls.push(fileUrl);
      }
    }

    let mergedImages: string[] = [];

    // add the images with the existing ones
    if (dto.existingImages) {
      try {
        const existing = Array.isArray(dto.existingImages)
          ? dto.existingImages
          : JSON.parse(dto.existingImages);
        mergedImages = [...existing, ...uploadedUrls];
      } catch {
        mergedImages = uploadedUrls;
      }
    } else {
      mergedImages = uploadedUrls;
    }

    // delete the deleted images from the bucket
    if (dto.deletedImages) {
      const deleted = Array.isArray(dto.deletedImages)
        ? dto.deletedImages
        : JSON.parse(dto.deletedImages);

      for (const imageUrl of deleted) {
        const key = imageUrl.split('.amazonaws.com/')[1];
        await this.s3Service.deleteObject(key);
      }
    }

    dto.images = mergedImages;

    const result = await this.catalogPropertyMaster.updatePropertyMaster(
      id,
      dto,
    );
    return {
      success: true,
      message: 'Property master updated successfully',
      data: result,
    };
  }

  async deletePropertyMaster(id: number) {
    await this.catalogPropertyMaster.deletePropertyMaster(id);
    return {
      success: true,
      message: 'Property master deleted successfully',
    };
  }
}
