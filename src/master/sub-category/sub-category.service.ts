import {
  CatalogSubCategoryRepo,
  CreateCatalogSubCategoryDto,
  UpdateCatalogSubCategoryDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class SubCategoryService {
  constructor(private catalogSubCategory: CatalogSubCategoryRepo) {}

  async createSubCategory(dto: CreateCatalogSubCategoryDto) {
    const result = await this.catalogSubCategory.createSubCategory(dto);
    return {
      success: true,
      message: 'Catalog sub category created successfully',
      data: result,
    };
  }

  async findSubCategoryById(id: number) {
    const result = await this.catalogSubCategory.findSubCategoryById(id);
    return {
      success: true,
      message: 'Catalog sub category data retrieved successfully',
      data: result,
    };
  }

  async findAllSubCategories({
    search,
    categoryCode,
    page,
    limit,
    inactive = false,
  }: {
    search?: string;
    categoryCode?: string;
    page?: number;
    limit?: number;
    inactive?: boolean;
  }) {
    const result = await this.catalogSubCategory.findAllSubCategories(
      search,
      categoryCode,
      page,
      limit,
      inactive,
    );
    return {
      success: true,
      message: 'Catalog sub categories retrieved successfully',
      ...result,
    };
  }

  async updateSubCategory(id: number, dto: UpdateCatalogSubCategoryDto) {
    const result = await this.catalogSubCategory.updateSubCategory(id, dto);
    return {
      success: true,
      message: 'Catalog sub category updated successfully',
      data: result,
    };
  }

  async deleteSubCategory(id: number) {
    await this.catalogSubCategory.deleteSubCategory(id);
    return {
      success: true,
      message: 'Catalog sub category deleted successfully',
    };
  }
}
