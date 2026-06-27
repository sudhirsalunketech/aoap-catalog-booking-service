import {
  CatalogCategoryRepo,
  CreateCatalogCategoryDto,
  ExportRepo,
  ExportRequestDto,
  FindAllCategoriesDto,
  PrepareExportOptions,
  StatusEnum,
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
    private readonly exportService: ExportRepo,
  ) {}

  async createCategory(dto: CreateCatalogCategoryDto, actorStaffId: string) {
    this.logger.log(
      'Attempting to create catalog category...',
      this.context,
      dto,
    );
    const result = await this.catalogCategory.createCategory(dto, actorStaffId);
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
    status,
    propertyId,
  }: FindAllCategoriesDto) {
    this.logger.log('Attempting to find categories...', this.context);
    const result = await this.catalogCategory.findAllCategories({
      search,
      page,
      limit,
      status,
      propertyId,
    });

    this.logger.log('Found categories successfully', this.context, result);

    return {
      success: true,
      message: 'Catalog categories retrieved successfully',
      ...result,
    };
  }

  async updateCategory(
    id: number,
    dto: UpdateCatalogCategoryDto,
    actorStaffId: string,
  ) {
    this.logger.log('Attempting to update category by id...', this.context, {
      id,
    });
    const result = await this.catalogCategory.updateCategory(
      id,
      dto,
      actorStaffId,
    );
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

  async deleteCategory(id: number, actorStaffId: string) {
    this.logger.log('Attempting to delete category by id...', this.context, {
      id,
    });
    await this.catalogCategory.deleteCategory(id, actorStaffId);
    this.logger.log('Deleted category by id successfully', this.context, {
      id,
    });
    return {
      success: true,
      message: 'Catalog category deleted successfully',
    };
  }

  async restoreCategory(id: number, actorStaffId: string) {
    this.logger.log('Attempting to restore category by id...', this.context, {
      id,
    });
    const result = await this.catalogCategory.restoreCategory(id, actorStaffId);
    this.logger.log('Restored category by id successfully', this.context, {
      id,
      result,
    });
    return {
      success: true,
      message: `Category "${result.name}" restored successfully`,
      data: result,
    };
  }

  public getCategoryExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToTrueFalse: true,
      includeOnly: [],
      filePrefix: 'category_export',
      title: 'Catalog Category Export Report',
    };
  }

  async export(query: FindAllCategoriesDto, body: ExportRequestDto) {
    const opts = this.getCategoryExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.catalogCategory.findAllCategories(query),
    });

    return payload;
  }
}
