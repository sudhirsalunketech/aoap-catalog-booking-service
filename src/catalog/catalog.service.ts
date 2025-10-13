import {
  CreateProductDto,
  ProductCatalogMaster,
  ProductCatalogRepo,
  S3Service,
  UpdateProductDto,
} from '@aoap/aoap-data-layer';
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class ProductCatalogService {
  constructor(
    private readonly productCatalogRepo: ProductCatalogRepo,
    private readonly s3: S3Service,
  ) {}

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

  /** Create product
   * - uploads files to S3 (if provided)
   * - constructs payload and passes to repository
   */
  async createProduct(
    dto: CreateProductDto,
    files?: Express.Multer.File[],
  ): Promise<ProductCatalogMaster> {
    let uploaded: string[] = dto.images ?? [];

    // if (files && files.length) {
    //   const urls = await this.s3.uploadFiles(files);
    //   uploaded = [...uploaded, ...urls];
    // }

    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name,
      description: dto.description,
      attributes: dto.attributes ?? {},
      images: uploaded,
      title: dto.title,
      overview: dto.overview,
      isActive: true,
      // For relations we only set minimal shape so TypeORM can map using join column
      property: { propertyId: dto.propertyId } as any,
      subCategory: { subCategoryId: dto.subCategoryId } as any,
    };

    const created = await this.productCatalogRepo.createProduct(payload);
    return created;
  }

  /** Update product
   * - fetch existing
   * - upload new files (if any) and append or replace depending on business rule
   * - call repository.updateProduct
   */
  async updateProduct(
    productId: number,
    dto: UpdateProductDto,
    files?: Express.Multer.File[],
  ): Promise<ProductCatalogMaster> {
    const existing = await this.productCatalogRepo.findById(productId);
    if (!existing) throw new NotFoundException('Product not found');

    let images = existing.images ?? [];

    if (files && files.length) {
      // const urls = await this.s3.uploadFiles(files);
      // images = [...images, ...urls];
    }

    const patch: Partial<ProductCatalogMaster> = {
      ...dto,
      images,
    };

    const updated = await this.productCatalogRepo.updateProduct(
      productId,
      patch,
    );
    if (!updated) throw new NotFoundException('Product not found after update');

    return updated;
  }

  async softDeleteProduct(productId: number): Promise<{ message: string }> {
    const existing = await this.productCatalogRepo.findById(productId);
    if (!existing) throw new NotFoundException('Product not found');

    await this.productCatalogRepo.softDeleteProduct(productId);
    return { message: 'Product soft deleted' };
  }

  async getById(productId: number) {
    const p = await this.productCatalogRepo.findById(productId);
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }

  async list(filters?: { propertyId?: number; subCategoryId?: number }) {
    return this.productCatalogRepo.listActive(filters);
  }
}
