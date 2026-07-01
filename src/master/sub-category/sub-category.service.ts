import {
  CatalogSubCategoryRepo,
  CreateCatalogSubCategoryDto,
  ExportRepo,
  ExportRequestDto,
  FindAllSubCategoriesDto,
  PrepareExportOptions,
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
    private readonly exportService: ExportRepo,
  ) {}

  async createSubCategory(
    dto: CreateCatalogSubCategoryDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to create catalog sub category...',
      this.context,
      dto,
    );
    const result = await this.catalogSubCategory.createSubCategory(
      dto,
      actorStaffId,
    );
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

  async findAllSubCategories(query: FindAllSubCategoriesDto) {
    this.logger.log('Attempting to find all sub categories...', this.context, {
      query,
    });

    const startedAt = Date.now();
    const result = await this.catalogSubCategory.findAllSubCategories(query);

    this.logger.log('Found all sub categories successfully', this.context, {
      durationMs: Date.now() - startedAt,
      total: result.pagination.total,
      returned: result.data.length,
      page: result.pagination.currentPage,
      limit: result.pagination.limit,
    });

    return result;
  }

  async updateSubCategory(
    id: number,
    dto: UpdateCatalogSubCategoryDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to update sub category by id...',
      this.context,
      { id },
    );
    const result = await this.catalogSubCategory.updateSubCategory(
      id,
      dto,
      actorStaffId,
    );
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

  async deleteSubCategory(id: number, actorStaffId: string) {
    this.logger.log(
      'Attempting to delete sub category by id...',
      this.context,
      { id },
    );
    await this.catalogSubCategory.deleteSubCategory(id, actorStaffId);
    this.logger.log('Deleted sub category by id successfully', this.context, {
      id,
    });
    return {
      success: true,
      message: 'Catalog sub category deleted successfully',
    };
  }

  public getSubCategoryExportProfile(): PrepareExportOptions & {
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
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'sub_category_export',
      title: 'Catalog Sub-Category Export Report',
    };
  }

  async export(query: FindAllSubCategoriesDto, body: ExportRequestDto) {
    const opts = this.getSubCategoryExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.catalogSubCategory.findAllSubCategories(query),
    });

    return payload;
  }
}
