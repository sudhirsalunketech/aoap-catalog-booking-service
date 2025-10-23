import {
  CatalogPropertyMasterRepo,
  CreatePropertyMasterDto,
  UpdatePropertyMasterDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PropertyMasterService {
  constructor(private catalogPropertyMaster: CatalogPropertyMasterRepo) {}

  async createPropertyMaster(dto: CreatePropertyMasterDto) {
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

  async updatePropertyMaster(id: number, dto: UpdatePropertyMasterDto) {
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
