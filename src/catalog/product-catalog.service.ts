import { Injectable } from '@nestjs/common';
import {
  ProductCatalogRepo,
  ProductCatalogMaster,
  CatalogListQueryDto,
} from '@aoap/aoap-data-layer';

@Injectable()
export class ProductCatalogService {
  constructor(private readonly productCatalogRepo: ProductCatalogRepo) {}

  async getFilteredCatalog(
    category?: string,
    subCategory?: string,
    search?: string,
    limit = 10,
    offset = 0,
    sortBy: 'name' | 'price' | 'date' = 'date',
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
  // /**
  //  * Fetch catalog with filters, pagination, and mapping
  //  */
  // public async getProductCatalogList(query: CatalogListQueryDto): Promise<{
  //   data: Partial<ProductCatalogMaster>[];
  //   total: number;
  //   page: number;
  //   limit: number;
  // }> {
  //   const page = query.page && query.page > 0 ? query.page : 1;
  //   const limit =
  //     query.limit && query.limit > 0 ? Math.min(query.limit, 100) : 20;
  //   const offset = (page - 1) * limit;

  //   const qb = this.productCatalogRepo.getProductCatalogList();

  //   // Free-text search
  //   if (query.q) {
  //     const q = `%${query.q.toLowerCase()}%`;
  //     qb.andWhere(
  //       '(LOWER(product.name) LIKE :q OR LOWER(product.description) LIKE :q)',
  //       { q },
  //     );
  //   }

  //   // Exact match filters
  //   if (query.categoryId) {
  //     qb.andWhere('category.category_id = :categoryId', {
  //       categoryId: query.categoryId,
  //     });
  //   }
  //   if (query.subCategoryId) {
  //     qb.andWhere('subCategory.sub_category_id = :subCategoryId', {
  //       subCategoryId: query.subCategoryId,
  //     });
  //   }

  //   if (typeof query.isActive === 'boolean') {
  //     qb.andWhere('product.isActive = :isActive', { isActive: query.isActive });
  //   }

  //   // Pagination
  //   qb.skip(offset).take(limit);

  //   // Order by newest first
  //   qb.orderBy('product.createdAt', 'DESC');

  //   // Execute
  //   const [entities, total] = await qb.getManyAndCount();
  //   const raw = await qb.getRawMany();

  //   // Map raw fields if needed
  //   const data = entities.map((e, idx) => ({
  //     ...e,
  //     categoryName: raw[idx]?.categoryName || null,
  //     subCategoryName: raw[idx]?.subCategoryName || null,
  //     mediaCount: e.media?.length || 0,
  //     unitsCount: e.units?.length || 0,
  //     amenitiesCount: e.amenities?.length || 0,
  //   }));

  //   return { data, total, page, limit };
  // }
}
