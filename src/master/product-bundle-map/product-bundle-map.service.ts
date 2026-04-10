import {
  WinstonLogger,
  CatalogProductBundleMapRepo,
  CreateProductBundleMapDto,
  FindProductBundleMapDto,
  UpdateProductBundleMapDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProductBundleMapService {
  private readonly context = ProductBundleMapService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly bundleMapRepo: CatalogProductBundleMapRepo,
  ) {}

  async findProductBundleMapById(productId: string) {
    this.logger.log(
      'Attempting to find product bundle mapping by id...',
      this.context,
      {
        productId,
      },
    );
    const result = await this.bundleMapRepo.findProductBundleMapById(productId);
    this.logger.log(
      'Found product bundle mapping by id successfully',
      this.context,
      { result: result },
    );
    return {
      success: true,
      message: 'Product bundle mapping retrieved successfully',
      data: result,
    };
  }

  async createProductBundleMap(dto: CreateProductBundleMapDto) {
    this.logger.log('Adding product bundle mappings ...', this.context, dto);
    const result = await this.bundleMapRepo.createProductBundleMap(dto);
    this.logger.log(
      'Product bundle mappings added successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Product bundle mappings added successfully',
      data: result,
    };
  }

  async getAllBundleMappings(dto: FindProductBundleMapDto) {
    this.logger.log('Fetching bundle mappings...', this.context, dto);
    const result = await this.bundleMapRepo.findAllProductBundleMap(dto);
    this.logger.log('Fetched bundle mappings successfully', this.context);
    return {
      success: true,
      message: 'Fetched bundle mappings successfully',
      ...result,
    };
  }

  async updateProductBundleMap(dto: UpdateProductBundleMapDto) {
    this.logger.log('Updating product bundle mappings...', this.context, dto);
    const result = await this.bundleMapRepo.updateProductBundleMap(dto);
    this.logger.log(
      'Product bundle mappings updated successfully',
      this.context,
    );
    return {
      success: true,
      message: 'Product bundle mappings updated successfully',
      result: result,
    };
  }

  async deleteProductBundleMap(productId: string): Promise<{
    success: boolean;
    message: string;
    data: unknown;
  }> {
    this.logger.log(
      'Attempting to delete all product bundle mappings...',
      this.context,
      {
        productId,
      },
    );
    const result = await this.bundleMapRepo.deleteProductBundleMap(productId);
    this.logger.log(
      'Deleted all product bundle mappings successfully',
      this.context,
    );
    return {
      success: true,
      message: 'Deleted all product bundle mappings successfully',
      data: result,
    };
  }
}
