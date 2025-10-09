import { Injectable } from '@nestjs/common';
import {
  ProductCatalogRepo,
  ProductCatalogMaster,
} from '@aoap/aoap-data-layer';

@Injectable()
export class ProductCatalogService {
  constructor(private readonly repo: ProductCatalogRepo) {}

  // Get all active products
  async getAllProducts(): Promise<ProductCatalogMaster[]> {
    return this.repo.findAllActive();
  }

  // Get filtered products by type (lodging or rv)
  async getProductsByType(search?: string): Promise<ProductCatalogMaster[]> {
    return this.repo.findFiltered(search);
  }
}
