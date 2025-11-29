import {
  WinstonLogger,
  CatalogProductBundleMapRepo,
  CreateProductBundleMapDto,
  FindProductBundleMapDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProductBundleMapService {
  private readonly context = ProductBundleMapService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly bundleMapRepo: CatalogProductBundleMapRepo,
  ) {}

  async addProductToBundle(dto: CreateProductBundleMapDto) {
    this.logger.log('Adding product to bundle...', this.context, dto);
    const result = await this.bundleMapRepo.createProductBundleMap(dto);
    this.logger.log(
      'Product added to bundle successfully',
      this.context,
      result,
    );
    return {
      message: 'Product added to bundle successfully',
      data: result,
    };
  }

  async getBundleMappings(dto: FindProductBundleMapDto) {
    this.logger.log('Fetching bundle mappings...', this.context, dto);
    const result = await this.bundleMapRepo.findAllProductBundleMap(dto);
    this.logger.log('Bundle mappings fetched successfully', this.context);
    return {
      message: 'Bundle mappings fetched successfully',
      ...result,
    };
  }

  async deleteProductBundleMap(bundleItemId: string, productId: string) {
    this.logger.log('Attempting to delete bundle mappings...', this.context, {
      bundleItemId,
      productId,
    });
    const result = await this.bundleMapRepo.deleteProductBundleMap(
      bundleItemId,
      productId,
    );
    this.logger.log('Deleted bundle mapping successfully', this.context);
    return {
      message: 'Deleted bundle mapping successfully',
      data: result,
    };
  }
}
