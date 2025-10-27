import {
  CatalogPropertyAmenitiesRepo,
  CreatePropertyAmenityDto,
  S3Service,
  UpdatePropertyAmenityDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PropertyAmenitiesService {
  constructor(
    private catalogPropertyAmenities: CatalogPropertyAmenitiesRepo,
    private s3Service: S3Service,
  ) {}

  async createPropertyAmenity(dto: CreatePropertyAmenityDto) {
    const result =
      await this.catalogPropertyAmenities.createPropertyAmenity(dto);
    return {
      success: true,
      message: 'Property amenity created successfully',
      data: result,
    };
  }

  async findPropertyAmenityById(id: number) {
    const result =
      await this.catalogPropertyAmenities.findPropertyAmenityById(id);
    return {
      success: true,
      message: 'Property amenity data retrieved successfully',
      data: result,
    };
  }

  async findAllPropertyAmenities({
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
    const result = await this.catalogPropertyAmenities.findAllPropertyAmenities(
      search,
      page,
      limit,
      inactive,
    );
    return {
      success: true,
      message: 'Property amenities retrieved successfully',
      ...result,
    };
  }

  async updatePropertyAmenity(id: number, dto: UpdatePropertyAmenityDto) {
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

    const result = await this.catalogPropertyAmenities.updatePropertyAmenity(
      id,
      dto,
    );
    return {
      success: true,
      message: 'Property amenity updated successfully',
      data: result,
    };
  }

  async deletePropertyAmenity(id: number) {
    await this.catalogPropertyAmenities.deletePropertyAmenity(id);
    return {
      success: true,
      message: 'Property amenity deleted successfully',
    };
  }

  async uploadImages(files: Express.Multer.File[]) {
    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/property-amenities/${uuidv4()}.${fileExtension}`;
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
