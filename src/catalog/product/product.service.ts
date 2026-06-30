import {
  CatalogProductMasterRepo,
  CatalogProductUnitRepo,
  CreateProductUnitsDto,
  DeleteProductUnitDto,
  ExportRepo,
  ExportRequestDto,
  FindAllProductUnitsDto,
  GetProductMasterListDto,
  PrepareExportOptions,
  UpdateProductUnitDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProductService {
  private readonly context = ProductService.name;

  constructor(
    private readonly productUnitRepo: CatalogProductUnitRepo,
    private readonly productMasterRepo: CatalogProductMasterRepo,
    private readonly exportService: ExportRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getProductMaster(dto: GetProductMasterListDto) {
    this.logger.log('Attempting to get product master...', this.context, dto);

    const result = await this.productMasterRepo.getProductMasterList(dto);

    this.logger.log(
      'Product master data retrieved successfully',
      this.context,
      {
        count: result.data.length,
        total: result.total,
      },
    );

    return {
      success: true,
      message: 'Product master data retrieved successfully',
      data: result.data,
      total: result.total,
    };
  }

  async createMultipleProductUnits(dto: CreateProductUnitsDto) {
    this.logger.log('Attempting to create product units...', this.context, dto);

    const result = await this.productUnitRepo.createProductUnits(dto);

    this.logger.log('Product units created successfully', this.context, {
      count: result.length,
    });

    return {
      success: true,
      message: 'Product units created successfully',
      data: result,
    };
  }

  async updateProductUnit(unitId: number, dto: UpdateProductUnitDto) {
    this.logger.log('Attempting to update product units...', this.context, dto);

    const result = await this.productUnitRepo.updateProductUnit(unitId, dto);

    this.logger.log('Product units updated successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Product units updated successfully',
      data: result,
    };
  }

  async deleteProductUnit(unitId: number) {
    this.logger.log('Attempting to delete product unit...', this.context, {
      unitId,
    });

    const result = await this.productUnitRepo.deleteProductUnit(unitId);

    this.logger.log('Product unit deleted successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Product unit deleted successfully',
      data: result,
    };
  }

  async getProductUnits(dto: FindAllProductUnitsDto) {
    this.logger.log('Attempting to get product units...', this.context, dto);

    const result = await this.productUnitRepo.findAllProductUnits(dto);

    this.logger.log('Product units retrieved successfully', this.context, {
      count: result.data.length,
      total: result.total,
    });

    const data = result.data || [];
    const total = result.total || 0;

    return {
      success: true,
      message: 'Product units retrieved successfully',
      data,
      total,
    };
  }

  public getProductUnitsExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By', 'Id'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      pdfIncludeOnly: [
        'unitName',
        'unitCode',
        'productName',
        'productCode',
        'unitStatus',
        'bookingStatus',
        'isActive',
      ],
      filePrefix: 'catalog_units_export',
      title: 'Accommodation Units Report',
    };
  }

  async export(query: FindAllProductUnitsDto, body: ExportRequestDto) {
    const opts = this.getProductUnitsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.getProductUnits(query),
    });

    return payload;
  }
}
