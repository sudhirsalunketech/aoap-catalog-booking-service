import {
  CatalogProductPriceMatrixRepo,
  CreateProductPriceMatrixDto,
  DayTypeEnum,
  ExportRepo,
  PrepareExportOptions,
  StatusEnum,
  UpdateProductPriceMatrixDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { CatalogPricingAdminNotificationService } from '../catalog-pricing-admin-notification.service';

@Injectable()
export class ProductPriceMatrixService {
  private readonly context = ProductPriceMatrixService.name;

  constructor(
    private readonly priceMatrixRepo: CatalogProductPriceMatrixRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
    private readonly adminNotificationService: CatalogPricingAdminNotificationService,
  ) {}

  async createProductPriceMatrix(
    dto: CreateProductPriceMatrixDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to create product price matrix...',
      this.context,
      dto,
    );
    const result = await this.priceMatrixRepo.createProductPriceMatrix(dto);
    this.adminNotificationService.notifyProductPriceMatrixChanged(
      'created',
      result,
      actorStaffId,
    );
    this.logger.log(
      'Product price matrix created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product price matrix created successfully',
      data: result,
    };
  }

  async findProductPriceMatrixById(id: string) {
    this.logger.log(
      'Attempting to find product price matrix by id...',
      this.context,
      {
        id,
      },
    );
    const result = await this.priceMatrixRepo.findProductPriceMatrixById(id);
    this.logger.log(
      'Found product price matrix by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product price matrix retrieved successfully',
      data: result,
    };
  }

  async findAllProductPriceMatrices({
    search,
    page,
    limit,
    status,
    productCodeId,
    propertyId,
    categoryId,
    subCategoryId,
    dayType,
    currencyCode,
  }: {
    search?: string;
    page?: number;
    limit?: number;
    status?: StatusEnum;
    productCodeId?: number;
    propertyId?: number;
    categoryId?: number;
    subCategoryId?: number;
    dayType?: DayTypeEnum;
    currencyCode?: string;
  }) {
    this.logger.log(
      'Attempting to find all product price matrices...',
      this.context,
    );
    const result = await this.priceMatrixRepo.findAllProductPriceMatrices({
      search,
      page,
      limit,
      status,
      productCodeId,
      propertyId,
      categoryId,
      subCategoryId,
      dayType,
      currencyCode,
    });
    this.logger.log(
      'Found all product price matrices successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product price matrices retrieved successfully',
      ...result,
    };
  }

  async updateProductPriceMatrix(
    id: string,
    dto: UpdateProductPriceMatrixDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to update product price matrix by id...',
      this.context,
      { id },
    );
    const result = await this.priceMatrixRepo.updateProductPriceMatrix(id, dto);
    this.adminNotificationService.notifyProductPriceMatrixChanged(
      'updated',
      result,
      actorStaffId,
    );
    this.logger.log(
      'Updated product price matrix by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product price matrix updated successfully',
      data: result,
    };
  }

  async deleteProductPriceMatrix(id: string, actorStaffId: string) {
    this.logger.log(
      'Attempting to delete product price matrix by id...',
      this.context,
      { id },
    );
    const result = await this.priceMatrixRepo.deleteProductPriceMatrix(id);
    this.adminNotificationService.notifyProductPriceMatrixChanged(
      'deleted',
      result,
      actorStaffId,
    );
    this.logger.log(
      'Deleted product price matrix by id successfully',
      this.context,
      {
        id,
      },
    );
    return {
      success: true,
      message: 'Product price matrix deleted successfully',
      data: result,
    };
  }

  async activateProductPriceMatrix(id: string) {
    this.logger.log(
      'Attempting to activate product price matrix by id...',
      this.context,
      { id },
    );
    const result = await this.priceMatrixRepo.activateProductPriceMatrix(id);
    this.logger.log(
      'Activated product price matrix by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product price matrix activated successfully',
      data: result,
    };
  }

  public getProductPriceMatrixExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'product_price_matrix_export',
      title: 'Product Price Matrix Export Report',
    };
  }

  async export(query: any, body: any) {
    const opts = this.getProductPriceMatrixExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      rows: body?.rows,
      fetchFn: () => this.priceMatrixRepo.findAllProductPriceMatrices(query),
    });

    return payload;
  }
}
