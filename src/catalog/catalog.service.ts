import {
  CatalogPropertyMasterRepo,
  CatalogSubCategoryRepo,
  CreateProductDto,
  ProductCatalogMaster,
  ProductCatalogRepo,
  S3Service,
  UpdateProductDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
@Injectable()
export class ProductCatalogService {
  constructor(
    private readonly productCatalogRepo: ProductCatalogRepo,
    private readonly s3: S3Service,
    private readonly propertyMasterRepo: CatalogPropertyMasterRepo,
    private readonly subCategoryRepo: CatalogSubCategoryRepo,
  ) {}

  async getFilteredCatalog(
    category?: string,
    subCategory?: string,
    productCode?: string,
    search?: string,
    limit = 10,
    page?: number,
    offset?: number,
    sortBy:
      | 'name'
      | 'description'
      | 'price'
      | 'createdAt'
      | 'updatedAt'
      | 'productId'
      | 'productCode'
      | 'category'
      | 'subCategory'
      | 'date' = 'date',
    sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    const safeLimit = Math.max(1, Number(limit) || 10);

    // 🧮 Calculate offset
    let safeOffset: number;
    if (offset !== undefined && !isNaN(Number(offset))) {
      safeOffset = Math.max(0, Number(offset));
    } else {
      const safePage = Math.max(1, Number(page) || 1);
      safeOffset = (safePage - 1) * safeLimit;
    }

    const result = await this.productCatalogRepo.findFiltered(
      category,
      subCategory,
      productCode,
      search,
      safeLimit,
      safeOffset,
      sortBy,
      sortOrder,
    );

    const cleanedData = this.cleanProductOutput(result.data);

    return {
      pagination: result.pagination,
      data: cleanedData,
    };
  }

  async productBasicInfo(limit?: number, offset?: number) {
    return await this.productCatalogRepo.findAllActiveProducts(limit, offset);
  }

  async getProductDetail(productId: number) {
    const product = await this.productCatalogRepo.findProductDetails(productId);
    if (!product) return null;

    const cleaned = this.cleanProductOutput([product]); // 👈 wrap it
    return cleaned[0]; // return the single cleaned product
  }

  /** Create product
   * - uploads files to S3 (if provided)
   * - constructs payload and passes to repository
   */
  async createProduct(dto: CreateProductDto) {
    // 1️⃣ Check if property exists
    const property = await this.propertyMasterRepo.findPropertyMasterById(
      dto.propertyId,
    );
    if (!property) {
      throw new NotFoundException(`Property ${dto.propertyId} not found`);
    }

    // 2️⃣ Check if subcategory exists
    const subCategory = await this.subCategoryRepo.findSubCategoryById(
      dto.subCategoryId,
    );
    if (!subCategory) {
      throw new NotFoundException(`SubCategory ${dto.subCategoryId} not found`);
    }

    // 3️⃣ Check if product code already exists
    const existingProduct = await this.productCatalogRepo.findByProductCode(
      dto.productCode,
    );
    if (existingProduct) {
      throw new BadRequestException(
        `Product code "${dto.productCode}" is already in use.`,
      );
    }

    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name,
      description: dto.description,
      attributes: dto.attributes ?? {},
      productCode: dto.productCode,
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

  async updateProductBasicInfo(id: number, dto: UpdateProductDto) {
    const existing = await this.productCatalogRepo.findById(id);
    if (!existing) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    const property = dto.propertyId
      ? await this.propertyMasterRepo.findPropertyMasterById(dto.propertyId)
      : null;
    if (!property) {
      throw new NotFoundException(`Property ${dto.propertyId} not found`);
    }

    const subCategory = dto.subCategoryId
      ? await this.subCategoryRepo.findSubCategoryById(dto.subCategoryId)
      : null;
    if (!subCategory) {
      throw new NotFoundException(`SubCategory ${dto.subCategoryId} not found`);
    }

    if (dto.productCode) {
      const existingProduct = await this.productCatalogRepo.findByProductCode(
        dto.productCode,
      );
      // ⚠️ Allow same product to keep its own code
      if (existingProduct && existingProduct.productId !== id) {
        throw new BadRequestException(
          `Product code "${dto.productCode}" is already in use by another product.`,
        );
      }
    }
    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name ?? existing.name,
      title: dto.title ?? existing.title,
      description: dto.description ?? existing.description,
      overview: dto.overview ?? existing.overview,
      attributes: dto.attributes ?? existing.attributes,
      productCode: dto.productCode ?? existing.productCode,
      property: property,
      subCategory: subCategory,
    };

    const updated = await this.productCatalogRepo.updateProductBasicInfo(
      id,
      payload,
    );

    if (!updated) {
      throw new NotFoundException(
        `Product with ID ${id} not found after update`,
      );
    }

    return this.cleanProductOutput([updated])[0];
  }

  async addProductImages(
    productId: number,
    imageUrls: string[],
    updatedBy: string,
  ) {
    // 1️⃣ Check product
    const product = await this.getById(productId);

    // 2️⃣ Merge old + new images (remove duplicates)
    const existingImages = product.images || [];
    const uniqueImages = Array.from(new Set([...existingImages, ...imageUrls]));

    // 3️⃣ Update metadata
    const updatedAt = new Date().toISOString();

    // 4️⃣ Save
    const updatedProduct = await this.productCatalogRepo.updateProductImages(
      productId,
      uniqueImages,
      updatedBy,
      updatedAt,
    );

    return { ...product, images: uniqueImages };
  }

  async deleteProductImage(
    productId: number,
    imageUrl: string,
    updatedBy?: string,
    updatedAt?: string,
  ) {
    // 1️⃣ Validate product existence
    const product = await this.getById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const existingImages = product.images || [];

    // 2️⃣ Check if imageUrl exists in DB
    const imageExists = existingImages.includes(imageUrl);
    if (!imageExists) {
      console.warn(
        `Image not found in DB for product ${productId}: ${imageUrl}`,
      );
      return { success: false, message: 'Image not found in DB' };
    }

    // 3️⃣ Filter out deleted image
    const updatedImages = existingImages.filter((url) => url !== imageUrl);

    // 4️⃣ Persist updated images in DB
    await this.productCatalogRepo.updateProductImages(
      productId,
      updatedImages,
      updatedBy,
      updatedAt,
    );
    // 5️⃣ Delete from S3 storage (only if found in DB)
    const bucket = process.env.AWS_S3_BUCKET;
    const key = imageUrl.split('.amazonaws.com/')[1];
    if (key) await this.s3.deleteObject(key, bucket);

    // 6️⃣ Return response
    return {
      success: true,
      message: 'Image deleted successfully',
    };
  }

  // 🧹 Mapper to clean and camelCase output
  private cleanProductOutput(data: ProductCatalogMaster[]) {
    return data.map((product) => ({
      catalog: {
        productId: product.productId,
        productName: product.name,
        productTitle: product.title,
        productCode: product.productCode,
        productDescription: product.description,
        productOverview: product.overview,
        attributes: product.attributes,
        productImages: product.images,
        productIsActive: product.isActive,
        productIsPublished: product.isPublished,
        productCreatedBy: product.createdBy,
        productCreatedAt: product.createdAt,
        productUpdatedBy: product.updatedBy,
        productUpdatedAt: product.updatedAt,
      },
      mediaImages: product.media?.map((m) => m.url) ?? [],
      category: product.subCategory.category
        ? {
            categoryId: product.subCategory.category.categoryId,
            categoryName: product.subCategory.category.name,
            categoryCode: product.subCategory.category.code,
            categoryDescription: product.subCategory.category.description,
          }
        : null,
      subCategory: product.subCategory
        ? {
            subCategoryId: product.subCategory.subCategoryId,
            subCategoryName: product.subCategory.name,
            subCategoryCode: product.subCategory.code,
            subCategoryDescription: product.subCategory.description,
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
          propertyAmenityType: a.propertyAmenity?.type,
          propertyAmenityImages: a.propertyAmenity?.images,
        })) ?? [],
      productPolicies: product.policy
        ? [
            {
              policyId: product.policy.policyId,
              checkInTime: product.policy.checkInTime,
              checkOutTime: product.policy.checkOutTime,
              petsAllowed: product.policy.petsAllowed,
              wheelchairAccessible: product.policy.wheelchairAccessible,
              smokingAllowed: product.policy.smokingAllowed,
              cancellationPolicy: product.policy.cancellationPolicy,
            },
          ]
        : [],
    }));
  }

  async getById(productId: number) {
    const p = await this.productCatalogRepo.findById(productId);
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }

  async getProductById(productId: number) {
    const product = await this.productCatalogRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');
    return this.cleanProductOutput([product])[0]; // clean single product
  }

  // Service method to toggle status
  async updateProductStatus(
    productId: number,
    status: boolean,
    currentUser?: string,
  ) {
    // 1️⃣ Fetch product
    const product = await this.getById(productId);
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const dto: UpdateProductDto = {
      propertyId: product.propertyId,
      name: product.name,
      productCode: product.productCode,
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

    const cleaned = this.cleanProductOutput([product]); // 👈 wrap it
    return { message: `Product ${action} successfully`, product: cleaned[0] };
  }

  async updateProductPublishStatus(
    productId: number,
    publish: boolean,
    currentUser?: string,
  ) {
    // 1️⃣ Check product exists
    const product = await this.getById(productId);
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    // 2️⃣ Convert boolean -> numeric
    const publishStatus = publish ? 1 : 0;

    // 3️⃣ Update fields
    product.isPublished = publishStatus;
    product.updatedAt = new Date();
    product.updatedBy = currentUser || 'system';

    // 4️⃣ Save product
    const updatedProduct =
      await this.productCatalogRepo.updateProductPublish(product);

    // 5️⃣ Response message
    const message =
      publishStatus === 1
        ? 'Product published successfully'
        : 'Product unpublished successfully';
    const cleaned = this.cleanProductOutput([updatedProduct]); // 👈 wrap it
    return { message, product: cleaned[0] };
  }

  async upsertProductCatalogAmenities(
    dataArray: { productId: number; amenityId: number }[],
  ) {
    if (!Array.isArray(dataArray) || dataArray.length === 0) {
      throw new BadRequestException('Request body must be a non-empty array');
    }

    const results: any[] = [];

    // 1️⃣ Group amenities by productId
    const productMap = new Map<number, number[]>();
    for (const item of dataArray) {
      const productId = item.productId;
      const amenityIds = [item.amenityId];
      if (!productMap.has(productId)) productMap.set(productId, []);
      const currentList = productMap.get(productId)!;
      for (const id of amenityIds)
        if (!currentList.includes(id)) currentList.push(id);
    }

    // 2️⃣ Process each product
    for (const [productId, amenityIds] of productMap.entries()) {
      try {
        // Check product exists
        const product = await this.productCatalogRepo.findById(productId);
        if (!product) throw new Error(`Product ${productId} not found`);

        // Fetch existing mappings
        const existingMappings =
          await this.productCatalogRepo.getAmenitiesByProduct(productId);
        const existingAmenityIds = existingMappings.map((a) =>
          Number(a.amenityId),
        );

        // Diff
        const toAdd = amenityIds.filter(
          (id) => !existingAmenityIds.includes(id),
        );
        const toKeep = amenityIds.filter((id) =>
          existingAmenityIds.includes(id),
        );
        const toDelete = existingAmenityIds.filter(
          (id) => !amenityIds.includes(id),
        );

        // Delete removed mappings
        await this.productCatalogRepo.deleteMappingsAmenities(
          productId,
          toDelete,
        );

        // Insert new mappings safely
        for (const amenityId of toAdd) {
          await this.productCatalogRepo.safeInsertMapping(productId, amenityId);
        }

        // Commit transaction

        // Final state
        const finalMappings =
          await this.productCatalogRepo.getAmenitiesByProduct(productId);

        results.push({
          productId,
          status: 'success',
          message: 'Product amenities updated successfully',
          data: finalMappings,
        });
      } catch (error) {
        results.push({
          productId,
          status: 'failed',
          message: error.message,
          data: [],
        });
      }
    }

    return {
      statusCode: 200,
      success: true,
      message: 'All product-amenity mappings updated successfully',
      data: results,
    };
  }

  async upsertProductCatalogUnits(
    units: {
      productId: number;
      unitCode: string;
      status: string;
      location?: Record<string, any>;
      name?: string;
      isActive?: boolean;
    }[],
    actionName?: string,
  ) {
    if (!Array.isArray(units) || units.length === 0) {
      throw new BadRequestException('Units array must be non-empty');
    }

    const results: any[] = [];

    for (const unit of units) {
      try {
        const existingUnit =
          await this.productCatalogRepo.getUnitByCodeAndProduct(
            unit.productId,
            unit.unitCode,
          );

        if (existingUnit) {
          // ✅ Update existing
          await this.productCatalogRepo.updateUnit(existingUnit.unitId, {
            ...unit,
            updatedBy: actionName || 'system',
          });

          results.push({
            productId: unit.productId,
            unitCode: unit.unitCode,
            status: 'updated',
            message: 'Unit updated successfully',
          });
        } else {
          // ✅ Insert new
          await this.productCatalogRepo.insertUnit({
            ...unit,
            createdBy: actionName || 'system',
          });

          results.push({
            productId: unit.productId,
            unitCode: unit.unitCode,
            status: 'created',
            message: 'Unit added successfully',
          });
        }
      } catch (error) {
        results.push({
          productId: unit.productId,
          unitCode: unit.unitCode,
          status: 'failed',
          message: error.message,
        });
      }
    }

    return {
      statusCode: 200,
      success: true,
      message: 'Units processed successfully',
      data: results,
    };
  }

  async getAllProductCatalogAmenities() {
    return this.productCatalogRepo.getAll();
  }
}
