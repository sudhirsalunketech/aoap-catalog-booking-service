import {
  CatalogProductBaseRateRepo,
  CreateProductBaseRateDto,
  ExportRepo,
  ExportRequestDto,
  FindAllProductBaseRatesDto,
  PrepareExportOptions,
  UpdateProductBaseRateDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { CatalogPricingAdminNotificationService } from '../catalog-pricing-admin-notification.service';

@Injectable()
export class ProductBaseRateService {
  private readonly context = ProductBaseRateService.name;

  constructor(
    private readonly baseRateRepo: CatalogProductBaseRateRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
    private readonly adminNotificationService: CatalogPricingAdminNotificationService,
  ) {}

  async createProductBaseRate(
    dto: CreateProductBaseRateDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to create product base rate...',
      this.context,
      dto,
    );
    const result = await this.baseRateRepo.createProductBaseRate(
      dto,
      actorStaffId,
    );
    this.logger.log(
      'Product base rate created successfully',
      this.context,
      result,
    );

    for (const created of result.created) {
      const full = await this.baseRateRepo.findProductBaseRateById(
        created.baseRateId,
      );
      this.adminNotificationService.notifyProductBaseRateChanged(
        'created',
        full,
        actorStaffId,
      );
    }

    const isBulk = result.created.length > 1 || result.skipped.length > 0;
    return {
      success: true,
      message: isBulk
        ? `Created ${result.created.length} product base rate(s) successfully`
        : 'Product base rate created successfully',
      data: result,
    };
  }

  async findProductBaseRateById(id: string) {
    this.logger.log('Attempting to find base rate by id...', this.context, {
      id,
    });
    const result = await this.baseRateRepo.findProductBaseRateById(id);
    this.logger.log('Found base rate by id successfully', this.context, result);
    return {
      success: true,
      message: 'Product base rate retrieved successfully',
      data: result,
    };
  }

  async findAllProductBaseRates({
    search,
    page,
    limit,
    status,
    productCodeId,
    currencyCode,
    propertyId,
    categoryId,
    subCategoryId,
  }: FindAllProductBaseRatesDto) {
    this.logger.log('Attempting to find all base rates...', this.context);
    const result = await this.baseRateRepo.findAllProductBaseRates({
      search,
      page,
      limit,
      status,
      productCodeId,
      currencyCode,
      propertyId,
      categoryId,
      subCategoryId,
    });
    this.logger.log('Found all base rates successfully', this.context, result);
    return {
      success: true,
      message: 'Product base rates retrieved successfully',
      ...result,
    };
  }

  async updateProductBaseRate(
    id: string,
    dto: UpdateProductBaseRateDto,
    actorStaffId: string,
  ) {
    this.logger.log('Attempting to update base rate by id...', this.context, {
      id,
    });
    const result = await this.baseRateRepo.updateProductBaseRate(
      id,
      dto,
      actorStaffId,
    );
    this.adminNotificationService.notifyProductBaseRateChanged(
      'updated',
      result,
      actorStaffId,
    );
    this.logger.log(
      'Updated base rate by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product base rate updated successfully',
      data: result,
    };
  }

  async deleteProductBaseRate(id: string, actorStaffId: string) {
    this.logger.log('Attempting to delete base rate by id...', this.context, {
      id,
    });
    const result = await this.baseRateRepo.deleteProductBaseRate(
      id,
      actorStaffId,
    );
    this.adminNotificationService.notifyProductBaseRateChanged(
      'deleted',
      result,
      actorStaffId,
    );
    this.logger.log('Deleted base rate by id successfully', this.context, {
      id,
    });
    return {
      success: true,
      message: 'Product base rate deleted successfully',
      data: result,
    };
  }

  async activateProductBaseRate(id: string, actorStaffId: string) {
    this.logger.log('Attempting to activate base rate by id...', this.context, {
      id,
    });
    const result = await this.baseRateRepo.activateProductBaseRate(
      id,
      actorStaffId,
    );
    this.logger.log(
      'Activated base rate by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product base rate activated successfully',
      data: result,
    };
  }

  public getProductBaseRateExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'product_base_rate_export',
      title: 'Product Base Rate Export Report',
    };
  }

  async export(query: FindAllProductBaseRatesDto, body: ExportRequestDto) {
    const opts = this.getProductBaseRateExportProfile();

    return this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.baseRateRepo.findAllProductBaseRates(query),
    });
  }
}
