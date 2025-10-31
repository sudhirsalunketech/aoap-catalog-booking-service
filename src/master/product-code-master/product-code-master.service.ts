import {
  CatalogProductCodeMasterRepo,
  CreateProductCodeMasterDto,
  UpdateProductCodeMasterDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProductCodeMasterService {
  constructor(private productCodeMasterRepo: CatalogProductCodeMasterRepo) {}

  async createProductCodeMaster(dto: CreateProductCodeMasterDto) {
    const result = await this.productCodeMasterRepo.createProductCode(dto);
    return {
      success: true,
      message: 'Product code master created successfully',
      data: result,
    };
  }

  async findById(id: number) {
    const result = await this.productCodeMasterRepo.findById(id);
    return {
      success: true,
      message: 'Product code master retrieved successfully',
      data: result,
    };
  }

  async findAll({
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
    const result = await this.productCodeMasterRepo.findAllProductCodes(
      search,
      page,
      limit,
      inactive,
    );
    return {
      success: true,
      message: 'Product code masters retrieved successfully',
      ...result,
    };
  }

  async update(id: number, dto: UpdateProductCodeMasterDto) {
    const result = await this.productCodeMasterRepo.updateProductCode(id, dto);
    return {
      success: true,
      message: 'Product code master updated successfully',
      data: result,
    };
  }

  async remove(id: number) {
    const result = await this.productCodeMasterRepo.deleteProductCode(id);
    return {
      success: true,
      message: 'Product code master deleted successfully',
      data: result,
    };
  }

  async publishProductCodeMaster(id: number, isPublished: number = 1) {
    const result = await this.productCodeMasterRepo.publishProductCode(
      id,
      isPublished,
    );
    return {
      success: true,
      message:
        isPublished === 1
          ? 'Product code master published successfully'
          : 'Product code master unpublished successfully',
      data: result,
    };
  }

  async publishProductCodeMasterByCode(code: string, isPublished: number = 1) {
    const result = await this.productCodeMasterRepo.publishProductCodeByCode(
      code,
      isPublished,
    );
    return {
      success: true,
      message:
        isPublished === 1
          ? 'Product code master published successfully (by code)'
          : 'Product code master unpublished successfully (by code)',
      data: result,
    };
  }
}
