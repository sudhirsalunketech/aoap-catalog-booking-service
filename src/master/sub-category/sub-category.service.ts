import {
  CatalogSubCategoryRepo,
  CreateCatalogSubCategoryDto,
  UpdateCatalogSubCategoryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class SubCategoryService {
  private readonly context = SubCategoryService.name;

  constructor(
    private catalogSubCategory: CatalogSubCategoryRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async createSubCategory(dto: CreateCatalogSubCategoryDto) {
    this.logger.log(
      'Attempting to create catalog sub category...',
      this.context,
      dto,
    );
    const result = await this.catalogSubCategory.createSubCategory(dto);
    this.logger.log(
      'Catalog sub category created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Catalog sub category created successfully',
      data: result,
    };
  }

  async findSubCategoryById(id: number) {
    this.logger.log('Attempting to find sub category by id...', this.context, {
      id,
    });
    const result = await this.catalogSubCategory.findSubCategoryById(id);
    this.logger.log(
      'Found sub category by id successfully',
      this.context,
      result,
    );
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
    this.logger.log('Attempting to find all sub categories...', this.context);
    const result = await this.catalogSubCategory.findAllSubCategories(
      search,
      categoryCode,
      page,
      limit,
      inactive,
    );
    this.logger.log(
      'Found all sub categories successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Catalog sub categories retrieved successfully',
      ...result,
    };
  }

  async updateSubCategory(id: number, dto: UpdateCatalogSubCategoryDto) {
    this.logger.log(
      'Attempting to update sub category by id...',
      this.context,
      { id },
    );
    const result = await this.catalogSubCategory.updateSubCategory(id, dto);
    this.logger.log(
      'Updated sub category by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Catalog sub category updated successfully',
      data: result,
    };
  }

  async deleteSubCategory(id: number) {
    this.logger.log(
      'Attempting to delete sub category by id...',
      this.context,
      { id },
    );
    await this.catalogSubCategory.deleteSubCategory(id);
    this.logger.log('Deleted sub category by id successfully', this.context, {
      id,
    });
    return {
      success: true,
      message: 'Catalog sub category deleted successfully',
    };
  }
}
