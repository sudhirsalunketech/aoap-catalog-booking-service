import {
  CatalogProductCodeMasterRepo,
  CreateProductCodeMasterDto,
  ExportRepo,
  ExportRequestDto,
  FindAllProductCodesDto,
  PrepareExportOptions,
  UpdateProductCodeMasterDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProductCodeMasterService {
  private readonly context = ProductCodeMasterService.name;

  constructor(
    private productCodeMasterRepo: CatalogProductCodeMasterRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
  ) {}

  async createProductCodeMaster(
    dto: CreateProductCodeMasterDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to create product code master...',
      this.context,
      dto,
    );
    const result = await this.productCodeMasterRepo.createProductCode(
      dto,
      actorStaffId,
    );
    this.logger.log(
      'Product code master created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product code master created successfully',
      data: result,
    };
  }

  async findProductCodeMasterById(id: number) {
    this.logger.log(
      'Attempting to find product code master by id...',
      this.context,
      { id },
    );
    const result = await this.productCodeMasterRepo.findById(id);
    this.logger.log(
      'Found product code master by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product code master retrieved successfully',
      data: result,
    };
  }

  async findAllProductCodesMaster({
    search,
    page,
    limit,
    status,
    propertyId,
    categoryId,
    subCategoryId,
  }: FindAllProductCodesDto) {
    this.logger.log(
      'Attempting to find all product code masters...',
      this.context,
    );
    const result = await this.productCodeMasterRepo.findAllProductCodes({
      search,
      page,
      limit,
      status,
      propertyId,
      categoryId,
      subCategoryId,
    });
    this.logger.log(
      'Found all product code masters successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product code masters retrieved successfully',
      ...result,
    };
  }

  async updateProductCodeMaster(
    id: number,
    dto: UpdateProductCodeMasterDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to update product code master by id...',
      this.context,
      { id },
    );
    const result = await this.productCodeMasterRepo.updateProductCode(
      id,
      dto,
      actorStaffId,
    );
    this.logger.log(
      'Updated product code master by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product code master updated successfully',
      data: result,
    };
  }

  async deleteProductCodeMaster(id: number, actorStaffId: string) {
    this.logger.log(
      'Attempting to delete product code master by id...',
      this.context,
      { id },
    );
    const result = await this.productCodeMasterRepo.deleteProductCode(
      id,
      actorStaffId,
    );
    this.logger.log(
      'Deleted product code master by id successfully',
      this.context,
      { id },
    );
    return {
      success: true,
      message: 'Product code master deleted successfully',
      data: result,
    };
  }

  async publishProductCodeMaster(id: number, isPublished: number = 1) {
    this.logger.log(
      'Attempting to publish product code master by id...',
      this.context,
      { id, isPublished },
    );
    const result = await this.productCodeMasterRepo.publishProductCode(
      id,
      isPublished,
    );
    this.logger.log(
      `Product code master ${isPublished === 1 ? 'published' : 'unpublished'} successfully`,
      this.context,
      { id },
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
    this.logger.log(
      'Attempting to publish product code master by code...',
      this.context,
      { code, isPublished },
    );
    const result = await this.productCodeMasterRepo.publishProductCodeByCode(
      code,
      isPublished,
    );
    this.logger.log(
      `Product code master ${isPublished === 1 ? 'published' : 'unpublished'} successfully (by code)`,
      this.context,
      { code },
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

  public getProductCodeExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'product_code_export',
      title: 'Product Code Export Report',
    };
  }

  async export(query: FindAllProductCodesDto, body: ExportRequestDto) {
    const opts = this.getProductCodeExportProfile();

    return this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.productCodeMasterRepo.findAllProductCodes(query),
    });
  }
}
