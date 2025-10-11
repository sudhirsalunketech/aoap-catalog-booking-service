import { Injectable } from '@nestjs/common';
import { ProductCatalogRepo, CatalogListQueryDto } from '@aoap/aoap-data-layer';

@Injectable()
export class ProductCatalogService {
  constructor(private readonly productCatalogRepo: ProductCatalogRepo) {}

  async getFilteredCatalog(
    category?: string,
    subCategory?: string,
    search?: string,
    limit = 10,
    offset = 0,
    sortBy: 'name' | 'date' = 'date',
    sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    return this.productCatalogRepo.findFiltered(
      category,
      subCategory,
      search,
      limit,
      offset,
      sortBy,
      sortOrder,
    );
  }

  async getProductDetail(productId: number) {
    return this.productCatalogRepo.findProductDetails(productId);
  }

  async getSubCategories(categoryId?: number) {
    return await this.productCatalogRepo.getSubCategories(categoryId);
  }

  async getActiveCategories(categoryId?: number) {
    return await this.productCatalogRepo.getActiveCategories(categoryId);
  }
}
