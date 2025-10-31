import {
  CatalogCategoryRepo,
  CreateCatalogCategoryDto,
  UpdateCatalogCategoryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CategoryService {
  private readonly context = CategoryService.name;

  constructor(
    private catalogCategory: CatalogCategoryRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async createCategory(dto: CreateCatalogCategoryDto) {
    this.logger.log(
      'Attempting to create catalog category...',
      this.context,
      dto,
    );
    const result = await this.catalogCategory.createCategory(dto);
    this.logger.log(
      'Catalog category created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Catalog category created successfully',
      data: result,
    };
  }

  async findCategoryById(id: number) {
    this.logger.log('Attempting to find category by id...', this.context, {
      id,
    });
    const result = await this.catalogCategory.findCategoryById(id);
    this.logger.log('Found category by id successfully', this.context, result);
    return {
      success: true,
      message: 'Catalog category data retrieved successfully',
      data: result,
    };
  }

  async findAllCategories({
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
    this.logger.log('Attempting to find categories...', this.context);
    const result = await this.catalogCategory.findAllCategories(
      search,
      page,
      limit,
      inactive,
    );

    this.logger.log('Found categories successfully', this.context, result);

    return {
      success: true,
      message: 'Catalog categories retrieved successfully',
      ...result,
    };
  }

  async updateCategory(id: number, dto: UpdateCatalogCategoryDto) {
    this.logger.log('Attempting to update category by id...', this.context, {
      id,
    });
    const result = await this.catalogCategory.updateCategory(id, dto);
    this.logger.log(
      'Updated category by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Catalog category updated successfully',
      data: result,
    };
  }

  async deleteCategory(id: number) {
    this.logger.log('Attempting to delete category by id...', this.context, {
      id,
    });
    await this.catalogCategory.deleteCategory(id);
    this.logger.log('Deleted category by id successfully', this.context, {
      id,
    });
    return {
      success: true,
      message: 'Catalog category deleted successfully',
    };
  }
}
