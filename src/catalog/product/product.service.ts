import {
  CatalogProductMasterRepo,
  CatalogProductUnitRepo,
  ExportRepo,
  ExportRequestDto,
  FindAllProductUnitsDto,
  GetProductMasterListDto,
  PrepareExportOptions,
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
      booleanToTrueFalse: true,
      includeOnly: [],
      filePrefix: 'product_units_export',
      title: 'Catalog Product Units Export Report',
    };
  }

  async export(query: FindAllProductUnitsDto, body: ExportRequestDto) {
    const opts = this.getProductUnitsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.getProductUnits(query),
    });

    return payload;
  }
}
