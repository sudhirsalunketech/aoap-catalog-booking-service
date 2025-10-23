import {
  CatalogPropertyAmenitiesRepo,
  CreatePropertyAmenityDto,
  UpdatePropertyAmenityDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PropertyAmenitiesService {
  constructor(private catalogPropertyAmenities: CatalogPropertyAmenitiesRepo) {}

  async createPropertyAmenity(dto: CreatePropertyAmenityDto) {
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

  async updatePropertyAmenity(id: number, dto: UpdatePropertyAmenityDto) {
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
