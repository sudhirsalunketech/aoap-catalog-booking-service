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
    status,
  }: FindAllCategoriesDto) {
    this.logger.log('Attempting to find categories...', this.context);
    const result = await this.catalogCategory.findAllCategories({
      search,
      page,
      limit,
      status,
    });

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
