import {
  CatalogPropertyMasterRepo,
  CreatePropertyMasterDto,
  S3Service,
  UpdatePropertyMasterDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PropertyMasterService {
  constructor(
    private catalogPropertyMaster: CatalogPropertyMasterRepo,
    private s3Service: S3Service,
  ) {}

  async createPropertyMaster(dto: CreatePropertyMasterDto) {
    const result = await this.catalogPropertyMaster.createPropertyMaster(dto);
    return {
      success: true,
      message: 'Property master created successfully',
      data: result,
    };
  }

  async findPropertyMasterById(id: number) {
    const result = await this.catalogPropertyMaster.findPropertyMasterById(id);
    return {
      success: true,
      message: 'Property master data retrieved successfully',
      data: result,
    };
  }

  async findAllPropertyMasters({
    search,
    page,
    limit,
    inactive,
  }: {
    search?: string;
    page?: number;
    limit?: number;
    inactive?: boolean;
  }) {
    const result = await this.catalogPropertyMaster.findAllPropertyMaster(
      search,
      page,
      limit,
      inactive,
    );
    return {
      success: true,
      message: 'Property master retrieved successfully',
      ...result,
    };
  }

  async updatePropertyMaster(id: number, dto: UpdatePropertyMasterDto) {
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

  async uploadImages(files: Express.Multer.File[]) {
    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/property-masters/${uuidv4()}.${fileExtension}`;
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        uploadedUrls.push(fileUrl);
      }
    }

    return {
      success: true,
      uploadedUrls,
    };
  }
}
