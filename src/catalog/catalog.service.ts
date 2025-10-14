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
  async createProduct(dto: CreateProductDto) {
    let uploaded: string[] = dto.images ?? [];
    const property = await this.productCatalogRepo.findPropertyId(
      dto.propertyId,
    );
    if (!property) {
      throw new NotFoundException(`Property ${dto.propertyId} not found`);
    }

    const subCategory = await this.productCatalogRepo.findSubCategoryId(
      dto.subCategoryId,
    );

    if (!subCategory) {
      throw new NotFoundException(`SubCategory ${dto.subCategoryId} not found`);
    }

    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name,
      description: dto.description,
      attributes: dto.attributes ?? {},
      images: uploaded,
      title: dto.title,
      overview: dto.overview,
      isActive: true,
      // For relations we only set minimal shape so TypeORM can map using join column
      property: property,
      subCategory: subCategory,
    };

    const created = await this.productCatalogRepo.createProduct(payload);
    // 2️⃣ Return cleaned output
    return this.cleanProductOutput([created])[0]; // wrap in array to reuse mapper
  }

  // 🧹 Mapper to clean output
  cleanProductOutput(data: ProductCatalogMaster[]) {
    return data.map((product) => ({
      productId: product.productId,
      productName: product.name,
      productTitle: product.title,
      productDescription: product.description,
      productOverview: product.overview,
      attributes: product.attributes,
      productImages: product.images,
      mediaImages: product.media?.map((m) => m.url) ?? [],
      subCategory: product.subCategory
        ? {
            subCategoryId: product.subCategory.subCategoryId,
            subCategoryname: product.subCategory.name,
            subCategorycode: product.subCategory.code,
            subCategorydescription: product.subCategory.description,
            category: product.subCategory.category
              ? {
                  categoryId: product.subCategory.category.categoryId,
                  categoryName: product.subCategory.category.name,
                  categoryDescription: product.subCategory.category.description,
                }
              : null,
          }
        : null,
      units:
        product.units?.map((u) => ({
          unitId: u.unitId,
          unitCode: u.unitCode,
          unitName: u.name,
          unitStatus: u.status,
        })) ?? [],
      amenities:
        product.amenities?.map((a) => ({
          amenityId: a.amenityId,
          amenityName: a.propertyAmenity?.name,
          propertyAmenitytype: a.propertyAmenity?.type,
          propertyAmenityimages: a.propertyAmenity?.images,
        })) ?? [],
    }));
  }

  /** Update product
   * - fetch existing
   * - upload new files (if any) and append or replace depending on business rule
   * - call repository.updateProduct
   */
  async updateProduct(
    productId: number,
    dto: UpdateProductDto,
  ): Promise<ProductCatalogMaster> {
    const existing = await this.productCatalogRepo.findById(productId);
    if (!existing) throw new NotFoundException('Product not found');

    let images = existing.images ?? [];

    const patch: Partial<UpdateProductDto> = {
      ...existing,
      ...dto,
      isActive: existing.isActive,
      updatedAt: dto.updatedAt ? new Date(dto.updatedAt) : new Date(), // 👈 Convert here
      updatedBy: dto.updatedBy,
    };
    if ('images' in dto) {
      const images = dto.images;

      if (typeof images === 'string') {
        if (images === '') {
          delete dto.images; // remove empty string
        } else {
          dto.images = [images]; // single image string → array
        }
      } else if (Array.isArray(images) && images.length === 0) {
        delete dto.images; // remove empty array
      }
    }

    // 4️⃣ Update product
    const updated = await this.productCatalogRepo.updateProduct(
      productId,
      patch,
    );
    if (!updated) throw new NotFoundException('Product not found after update');

    return updated;
  }

  async getById(productId: number) {
    const p = await this.productCatalogRepo.findById(productId);
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }

  // Service method to toggle status
  async updateProductStatus(
    productId: number,
    status: boolean,
    currentUser?: string,
  ): Promise<{ message: string; product: ProductCatalogMaster }> {
    // 1️⃣ Fetch product
    const product = await this.getById(productId);
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const dto: UpdateProductDto = {
      isActive: status,
      updatedAt: new Date(), // 👈 Convert here

      updatedBy: currentUser,
    };

    // 3️⃣ Save changes
    const updatedProduct = await this.productCatalogRepo.updateProductStatus(
      productId,
      dto,
    );

    // 4️⃣ Return response
    const action = status ? 'restored' : 'deactivated';
    return {
      message: `Product ${action} successfully`,
      product: product,
    };
  }
}
