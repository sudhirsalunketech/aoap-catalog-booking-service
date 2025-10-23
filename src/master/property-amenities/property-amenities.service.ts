import {
  CatalogPropertyAmenitiesRepo,
  CreatePropertyAmenityDto,
  S3Service,
  UpdatePropertyAmenityDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PropertyAmenitiesService {
  constructor(
    private catalogPropertyAmenities: CatalogPropertyAmenitiesRepo,
    private s3Service: S3Service,
  ) {}

  async createPropertyAmenity(
    files: Express.Multer.File[],
    dto: CreatePropertyAmenityDto,
  ) {
    const uploadedUrls: string[] = [];

    for (const file of files) {
      const uniqueKey = `public/catalog/property-amenities/${Date.now()}-${file.originalname}`;
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      const fileUrl = response.url;
      uploadedUrls.push(fileUrl);
    }

    dto.images = uploadedUrls;

    const result =
      await this.catalogPropertyAmenities.createPropertyAmenity(dto);
    return {
      success: true,
      message: 'Property amenity created successfully',
      data: result,
    };
  }

  async findAllPropertyAmenities({
    search,
    page,
    limit,
  }: {
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const result = await this.catalogPropertyAmenities.findAllPropertyAmenities(
      search,
      page,
      limit,
    );
    return {
      success: true,
      message: 'Property amenities retrieved successfully',
      ...result,
    };
  }

  async updatePropertyAmenity(
    id: number,
    files: Express.Multer.File[],
    dto: UpdatePropertyAmenityDto,
  ) {
    // Handle new image uploads
    const uploadedUrls: string[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        // Handle S3 upload
        const uniqueKey = `public/events/${Date.now()}-${file.originalname}`;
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
}
