import {
  CatalogCategoryRepo,
  CatalogProductBundleMapRepo,
  CatalogProductCodeMasterRepo,
  CatalogPropertyMasterRepo,
  CatalogSubCategoryRepo,
  CreateProductDto,
  FindProductUnitsDto,
  GetProductAmenitiesResponseDto,
  GetProductNameListDto,
  GetUnitNameListDto,
  ProductCatalogMaster,
  ProductCatalogMasterAddUpdateImagesDto,
  ProductCatalogRepo,
  ProductMasterAdditionalDataDto,
  S3Service,
  UpdateProductDto,
  UpdateProductUnitsDto,
  WinstonLogger,
  applyProductCatalogImageUpdate,
  getFeaturedImageUrls,
  mergeFeaturedImageUrls,
  productImagesIncludeUrl,
  removeImageByUrl,
  resolveProductCatalogImages,
  toLegacyImageUrls,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ProductCatalogService {
  private readonly context = ProductCatalogService.name;

  constructor(
    private readonly productCatalogRepo: ProductCatalogRepo,
    private readonly s3: S3Service,
    private readonly propertyMasterRepo: CatalogPropertyMasterRepo,
    private readonly categoryRepo: CatalogCategoryRepo,
    private readonly subCategoryRepo: CatalogSubCategoryRepo,
    private readonly productCodeMasterRepo: CatalogProductCodeMasterRepo,
    private readonly logger: WinstonLogger,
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
    this.logger.log('Fetching filtered catalog', this.context, {
      category,
      subCategory,
      productCode,
      search,
      limit,
      page,
      offset,
      sortBy,
      sortOrder,
    });

    try {
      const safeLimit = Math.max(1, Number(limit) || 10);

      // Calculate offset
      let safeOffset: number;
      if (offset !== undefined && !isNaN(Number(offset))) {
        safeOffset = Math.max(0, Number(offset));
      } else {
        const safePage = Math.max(1, Number(page) || 1);
        safeOffset = (safePage - 1) * safeLimit;
      }

      this.logger.log(
        'Fetching filtered products from repository',
        this.context,
        {
          safeLimit,
          safeOffset,
        },
      );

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

      // Calculate total unit count across all products
      const totalUnitCount = cleanedData.reduce(
        (sum, product) => sum + (product.unitCount || 0),
        0,
      );

      this.logger.log('Filtered catalog fetched successfully', this.context, {
        dataCount: cleanedData.length,
        totalUnitCount,
        pagination: result.pagination,
      });

      return {
        pagination: result.pagination,
        data: cleanedData,
        totalUnitCount,
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch filtered catalog',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          category,
          subCategory,
          productCode,
          search,
          limit,
          page,
          offset,
        },
      );
      throw error;
    }
  }

  async productBasicInfo(limit?: number, offset?: number) {
    this.logger.log('Fetching basic product info', this.context, {
      limit,
      offset,
    });

    try {
      const result = await this.productCatalogRepo.findAllActiveProducts(
        limit,
        offset,
      );

      this.logger.log('Basic product info fetched successfully', this.context, {
        dataCount: result.data.length,
        total: result.total,
        limit,
        offset,
      });

      return result;
    } catch (error) {
      this.logger.error(
        'Failed to fetch basic product info',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { limit, offset },
      );
      throw error;
    }
  }

  /**
   * Lightweight list of active products with only productId, productCode and productName.
   * Intended for dropdowns / selectors where full catalog payload is not required.
   */
  async getProductCodeNameList() {
    this.logger.log(
      'Fetching product code-name list from basic info',
      this.context,
    );

    try {
      const result = await this.productCatalogRepo.findAllActiveProducts(
        undefined,
        undefined,
      );

      const items = result.data.map((product) => ({
        productId: product.productId,
        productCode: product.productCode,
        productName: product.name,
      }));

      this.logger.log('Product code-name list fetched', this.context, {
        count: items.length,
      });

      return items;
    } catch (error) {
      this.logger.error(
        'Failed to fetch product code-name list',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      throw error;
    }
  }

  async getProductNameList(dto: GetProductNameListDto) {
    this.logger.log('Fetching product name list', this.context, dto);

    try {
      const result = await this.productCatalogRepo.findProductNameList(dto);

      this.logger.log('Product name list fetched successfully', this.context, {
        count: result.data.length,
        total: result.total,
      });

      return {
        status: true,
        message: 'Product list fetched successfully',
        data: result,
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch product name list',
        error instanceof Error ? error.stack : String(error),
        this.context,
        dto,
      );
      throw error;
    }
  }

  async getUnitNameList(dto: GetUnitNameListDto) {
    this.logger.log('Fetching unit name list', this.context, dto);

    try {
      const result = await this.productCatalogRepo.findUnitNameList(dto);

      this.logger.log('Unit name list fetched successfully', this.context, {
        count: result.data.length,
        total: result.total,
      });

      return {
        status: true,
        message: 'Unit list fetched successfully',
        data: result,
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch unit name list',
        error instanceof Error ? error.stack : String(error),
        this.context,
        dto,
      );
      throw error;
    }
  }

  async getProductDetail(productId: number) {
    if (!Number.isFinite(productId) || productId <= 0) {
      this.logger.warn('Invalid product ID for catalog detail', this.context, {
        productId,
      });
      return {
        status: false,
        message:
          'Invalid product ID. Please provide a valid numeric catalog ID.',
        data: null,
      };
    }

    this.logger.log('Fetching product detail', this.context, { productId });
    const product = await this.productCatalogRepo.findProductDetails(productId);
    if (!product) {
      this.logger.warn(`Product ${productId} not found`, this.context);
      return {
        status: false,
        message: `Catalog details not found for product ID ${productId}. Please verify the ID is correct.`,
        data: null,
      };
    }
    const cleaned = this.cleanProductOutput([product])[0];
    this.logger.log(
      'Product detail fetched successfully',
      this.context,
      cleaned,
    );
    return {
      status: true,
      message: 'Catalog details fetched successfully.',
      data: cleaned,
    };
  }

  /** Create product
   * - uploads files to S3 (if provided)
   * - constructs payload and passes to repository
   */
  async createProduct(dto: CreateProductDto) {
    this.logger.log('Creating new product', this.context, dto);

    await this.validateCatalogBasicInfoMapping(
      dto.productCode,
      dto.propertyId,
      dto.categoryId,
      dto.subCategoryId,
    );

    const property = await this.propertyMasterRepo.findPropertyMasterById(
      dto.propertyId,
    );
    const category = await this.categoryRepo.findCategoryById(dto.categoryId);
    const subCategory = await this.subCategoryRepo.findSubCategoryEntityById(
      dto.subCategoryId,
    );

    const existingProduct = await this.productCatalogRepo.findByProductCode(
      dto.productCode,
    );
    if (existingProduct) {
      throw new BadRequestException('Product code is already in use');
    }

    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name,
      description: dto.description,
      attributes: dto.attributes ?? {},
      productCode: dto.productCode,
      title: dto.title,
      overview: dto.overview,
      isActive: true,
      propertyId: dto.propertyId,
      categoryId: dto.categoryId,
      subCategoryId: dto.subCategoryId,
      property,
      category,
      subCategory,
    };

    const created = await this.productCatalogRepo.createProduct(payload);
    const cleaned = this.cleanProductOutput([created])[0];
    this.logger.log('Product created successfully', this.context, cleaned);
    return cleaned;
  }

  async updateProductBasicInfo(id: number, dto: UpdateProductDto) {
    this.logger.log('Updating product basic info', this.context, { id, dto });

    const existing = await this.productCatalogRepo.findById(id);
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    await this.validateCatalogBasicInfoMapping(
      dto.productCode,
      dto.propertyId,
      dto.categoryId,
      dto.subCategoryId,
    );

    const property = await this.propertyMasterRepo.findPropertyMasterById(
      dto.propertyId,
    );
    const category = await this.categoryRepo.findCategoryById(dto.categoryId);
    const subCategory = await this.subCategoryRepo.findSubCategoryEntityById(
      dto.subCategoryId,
    );

    const existingProduct = await this.productCatalogRepo.findByProductCode(
      dto.productCode,
    );
    if (existingProduct && existingProduct.productId !== id) {
      throw new BadRequestException(
        'Product code is already in use by another product',
      );
    }

    const payload: Partial<ProductCatalogMaster> = {
      name: dto.name ?? existing.name,
      title: dto.title ?? existing.title,
      description: dto.description ?? existing.description,
      overview: dto.overview ?? existing.overview,
      attributes: dto.attributes ?? existing.attributes,
      productCode: dto.productCode ?? existing.productCode,
      propertyId: dto.propertyId,
      categoryId: dto.categoryId,
      subCategoryId: dto.subCategoryId,
      property,
      category,
      subCategory,
    };

    const updated = await this.productCatalogRepo.updateProductBasicInfo(
      id,
      payload,
    );

    if (!updated) {
      throw new NotFoundException('Product not found');
    }

    const cleaned = this.cleanProductOutput([updated])[0];
    this.logger.log('Product updated successfully', this.context, cleaned);
    return cleaned;
  }

  private async validateCatalogBasicInfoMapping(
    productCode: string,
    propertyId: number,
    categoryId: number,
    subCategoryId: number,
  ) {
    let property;
    try {
      property =
        await this.propertyMasterRepo.findPropertyMasterById(propertyId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new BadRequestException('Invalid property');
      }
      throw error;
    }
    if (!property.isActive) {
      throw new BadRequestException('Property is not active');
    }

    let category;
    try {
      category = await this.categoryRepo.findCategoryById(categoryId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new BadRequestException('Invalid category');
      }
      throw error;
    }
    if (!category.isActive) {
      throw new BadRequestException('Category is not active');
    }
    if (Number(category.propertyId) !== Number(propertyId)) {
      throw new BadRequestException(
        'Category does not belong to the selected property',
      );
    }

    let subCategory;
    try {
      subCategory =
        await this.subCategoryRepo.findSubCategoryEntityById(subCategoryId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new BadRequestException('Invalid sub-category');
      }
      throw error;
    }
    if (!subCategory.isActive) {
      throw new BadRequestException('Sub-category is not active');
    }
    if (Number(subCategory.categoryId) !== Number(categoryId)) {
      throw new BadRequestException(
        'Sub-category does not belong to the selected category',
      );
    }

    const productCodeMaster =
      await this.productCodeMasterRepo.findByProductCode(productCode);
    if (!productCodeMaster) {
      throw new BadRequestException('Invalid product code');
    }
    if (!productCodeMaster.isActive) {
      throw new BadRequestException('Product code is not active');
    }

    if (
      Number(productCodeMaster.propertyId) !== Number(propertyId) ||
      Number(productCodeMaster.categoryId) !== Number(categoryId) ||
      Number(productCodeMaster.subCategoryId) !== Number(subCategoryId)
    ) {
      throw new BadRequestException(
        'Product code does not match the selected property, category and sub-category',
      );
    }
  }

  async addProductImages(
    productId: number,
    imageUrls: string[],
    updatedBy: string,
  ) {
    this.logger.log('Adding product images', this.context, {
      productId,
      imageUrls,
    });

    // 1️⃣ Check product
    const product = await this.getById(productId);

    // 2️⃣ Merge old + new featured images (remove duplicates)
    const currentImages = resolveProductCatalogImages(product);
    const updatedImages = mergeFeaturedImageUrls(currentImages, imageUrls);

    // 3️⃣ Update metadata
    const updatedAt = new Date().toISOString();

    // 4️⃣ Save
    await this.productCatalogRepo.updateProductImages(
      productId,
      updatedImages,
      updatedBy,
      updatedAt,
    );

    const legacyUrls = toLegacyImageUrls(updatedImages);

    this.logger.log(
      'Product images added successfully',
      this.context,
      legacyUrls,
    );

    return { ...product, images: legacyUrls, imagesV2: updatedImages };
  }

  async deleteProductImage(
    productId: number,
    imageUrl: string,
    updatedBy?: string,
    updatedAt?: string,
  ) {
    this.logger.log('Deleting product image', this.context, {
      productId,
      imageUrl,
    });

    // 1️⃣ Validate product existence
    const product = await this.getById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const currentImages = resolveProductCatalogImages(product);

    // 2️⃣ Check if imageUrl exists in DB
    const imageExists = productImagesIncludeUrl(currentImages, imageUrl);
    if (!imageExists) {
      this.logger.warn(
        `Image not found in DB for product ${productId}`,
        this.context,
      );
      return { success: false, message: 'Image not found in DB' };
    }

    // 3️⃣ Filter out deleted image
    const updatedImages = removeImageByUrl(currentImages, imageUrl);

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

    this.logger.log('Image deleted successfully', this.context, {
      productId,
      imageUrl,
    });
    // 6️⃣ Return response
    return {
      success: true,
      message: 'Image deleted successfully',
    };
  }

  // 🧹 Mapper to clean and camelCase output
  private cleanProductOutput(data: ProductCatalogMaster[]) {
    return data.map((product) => {
      const units =
        product.units?.map((u) => ({
          unitId: u.unitId,
          unitCode: u.unitCode,
          unitName: u.name,
          unitStatus: u.status,
        })) ?? [];

      const amenities =
        product.amenities?.map((a) => ({
          amenityId: a.amenityId,
          amenityName: a.subCategory.name,
          propertyAmenityCode: a.subCategory.code,
          propertyAmenityDescription: a.subCategory.description,
        })) ?? [];

      const categoryEntity = product.category ?? product.subCategory?.category;

      const resolvedImages = resolveProductCatalogImages(product);
      const legacyProductImages = toLegacyImageUrls(resolvedImages);

      return {
        catalog: {
          productId: product.productId,
          productName: product.name,
          productTitle: product.title,
          productCode: product.productCode,
          productDescription: product.description,
          productOverview: product.overview,
          attributes: product.attributes,
          productImages: legacyProductImages,
          featuredImages: resolvedImages.featuredImages,
          sleepingArrangements: resolvedImages.sleepingArrangements,
          productIsActive: product.isActive,
          productIsPublished: product.isPublished,
          productCreatedBy: product.createdBy,
          productCreatedAt: product.createdAt,
          productUpdatedBy: product.updatedBy,
          productUpdatedAt: product.updatedAt,
        },
        mediaImages: product.media?.map((m) => m.url) ?? [],
        category: categoryEntity
          ? {
              categoryId: categoryEntity.categoryId,
              categoryName: categoryEntity.name,
              categoryCode: categoryEntity.code,
              categoryDescription: categoryEntity.description,
            }
          : product.categoryId
            ? { categoryId: product.categoryId }
            : null,
        property: product.property
          ? {
              propertyId: product.property.propertyId,
              propertyName: product.property.name,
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
        units: units,
        unitCount: units.length,
        amenities: amenities,
        amenityCount: amenities.length,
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
      };
    });
  }

  async getById(productId: number) {
    this.logger.log('Fetching product by ID', this.context, { productId });

    try {
      const product = await this.productCatalogRepo.findById(productId);

      if (!product) {
        this.logger.warn('Product not found', this.context, { productId });
        throw new NotFoundException('Product not found');
      }

      this.logger.log('Product fetched successfully', this.context, {
        productId,
      });
      return product;
    } catch (error) {
      this.logger.error(
        `Error fetching product by ID: ${productId}`,
        error.stack,
        this.context,
        { message: error.message },
      );
      throw error;
    }
  }

  async getProductById(productId: number) {
    this.logger.log('Fetching product details by ID', this.context, {
      productId,
    });

    try {
      const product = await this.productCatalogRepo.findById(productId);

      if (!product) {
        this.logger.warn('Product not found', this.context, { productId });
        throw new NotFoundException('Product not found');
      }

      const cleaned = this.cleanProductOutput([product])[0];

      this.logger.log(
        'Product details fetched and cleaned successfully',
        this.context,
        {
          productId,
          cleanedKeys: Object.keys(cleaned),
        },
      );

      return cleaned;
    } catch (error) {
      this.logger.error(
        `Error fetching or cleaning product by ID: ${productId}`,
        error.stack,
        this.context,
        { message: error.message },
      );
      throw error;
    }
  }

  /**
   * Returns flat list of units with product context.
   * Optional filters: productId, unitCode, unitName (contains, case-insensitive).
   */
  async getProductUnits(dto: FindProductUnitsDto) {
    const { productId, unitCode, unitName } = dto;

    this.logger.log('Fetching product units list', this.context, {
      productId,
      unitCode,
      unitName,
    });

    try {
      const unitsFromRepo = await this.productCatalogRepo.getUnits({
        productId,
        unitCode,
        unitName,
      });

      const units = unitsFromRepo.map((u) => ({
        productId: u.productId,
        productName: u.product?.name ?? null,
        unitId: u.unitId,
        unitCode: u.unitCode,
        unitName: u.name ?? null,
        unitStatus: u.status ?? null,
      }));

      this.logger.log('Product units list fetched', this.context, {
        count: units.length,
      });

      return {
        success: true,
        message: 'Product units list fetched',
        data: units,
      };
    } catch (error) {
      this.logger.error(
        'Failed to fetch product units list',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      throw error;
    }
  }

  async updateProductCatalogUnits(dto: UpdateProductUnitsDto) {
    this.logger.log('Attempting to upsert product units...', this.context, dto);

    const existingUnits = await this.productCatalogRepo.getUnitsByProduct(
      dto.productId,
    );
    const existingUnitMap = new Map(
      existingUnits.map((u) => [Number(u.unitId), u]),
    );

    for (const unit of dto.units) {
      const existing = unit.unitId
        ? existingUnitMap.get(Number(unit.unitId))
        : undefined;
      const existingImages = Array.isArray(existing?.images)
        ? existing.images
        : [];

      const newImages = unit.images || [];
      const deletedImages = unit.deletedImages || [];
      let finalImages = Array.from(new Set([...existingImages, ...newImages]));

      if (deletedImages.length > 0) {
        await Promise.allSettled(
          deletedImages.map(async (url: string) => {
            const key = this.extractS3KeyFromUrl(url);
            if (!key) return;
            await this.s3.deleteObject(key);
          }),
        );

        const deletedSet = new Set(deletedImages);
        finalImages = finalImages.filter((url) => !deletedSet.has(url));
      }

      unit.images = finalImages;
    }

    const updatedUnits = await this.productCatalogRepo.updateProductUnits(dto);

    const units = updatedUnits.map((u) => ({
      productId: u.productId,
      productName: u.product?.name ?? null,
      unitId: u.unitId,
      unitCode: u.unitCode,
      unitName: u.name ?? null,
      unitStatus: u.status ?? null,
    }));

    this.logger.log('Product units upserted successfully', this.context, {
      units: units.length,
    });

    return {
      success: true,
      message: 'Product units upserted successfully',
      data: units,
    };
  }

  // Service method to toggle status
  async updateProductStatus(
    productId: number,
    status: boolean,
    currentUser?: string,
  ) {
    this.logger.log('Updating product status', this.context, {
      productId,
      status,
    });

    // 1️⃣ Fetch product
    const product = await this.getById(productId);
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const dto: UpdateProductDto = {
      propertyId: product.propertyId,
      categoryId: product.categoryId ?? product.subCategory?.categoryId,
      subCategoryId: product.subCategoryId,
      name: product.name,
      productCode: product.productCode,
      isActive: status,
      updatedAt: new Date(),
      updatedBy: currentUser,
    };

    // 3️⃣ Save changes
    const updatedProduct = await this.productCatalogRepo.updateProductStatus(
      productId,
      dto,
    );

    // 4️⃣ Return response
    const action = status ? 'restored' : 'deactivated';
    this.logger.log(`Product ${action} successfully`, this.context, {
      productId,
    });

    const cleaned = this.cleanProductOutput([product]); // 👈 wrap it
    return { message: `Product ${action} successfully`, product: cleaned[0] };
  }

  async updateProductPublishStatus(
    productId: number,
    publish: boolean,
    currentUser?: string,
  ) {
    this.logger.log('Updating product publish status', this.context, {
      productId,
      publish,
    });

    // 1️⃣ Check product exists
    const product = await this.getById(productId);
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    // 1️⃣.a Ensure product has at least one image before publishing
    if (publish) {
      const images = Array.isArray((product as any).images)
        ? (product as any).images
        : [];
      if (!images.length) {
        this.logger.warn(
          'Attempted to publish product without images',
          this.context,
          { productId },
        );
        throw new BadRequestException(
          'Product cannot be published without at least one image.',
        );
      }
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
    this.logger.log(message, this.context, cleaned);

    return { message, product: cleaned[0] };
  }

  async upsertProductCatalogAmenities(
    dataArray: { productId: number; amenityId: number }[],
  ) {
    this.logger.log(
      'Upserting product catalog amenities',
      this.context,
      dataArray,
    );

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
        this.logger.debug?.(
          `Processing product ${productId} amenities: ${amenityIds}`,
          this.context,
        );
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

        this.logger.log(
          `Product ${productId} amenities updated successfully`,
          this.context,
          { added: toAdd, removed: toDelete, final: finalMappings },
        );
      } catch (error) {
        this.logger.error(
          `Failed to update product ${productId} amenities`,
          error.stack,
          this.context,
          { message: error.message },
        );
        results.push({
          productId,
          status: 'failed',
          message: error.message,
          data: [],
        });
      }
    }

    const response = {
      statusCode: 200,
      success: true,
      message: 'All product-amenity mappings updated successfully',
      data: results,
    };

    this.logger.log(
      'Completed upserting all product amenities',
      this.context,
      response,
    );
    return response;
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
    this.logger.log('Upserting product catalog units', this.context, {
      units,
      actionName,
    });

    if (!Array.isArray(units) || units.length === 0) {
      throw new BadRequestException('Units array must be non-empty');
    }

    const results: any[] = [];

    for (const unit of units) {
      try {
        this.logger.debug?.(
          `Processing unit ${unit.unitCode}`,
          this.context,
          unit,
        );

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

          this.logger.log(
            `Unit ${unit.unitCode} updated successfully for product ${unit.productId}`,
            this.context,
          );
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

          this.logger.log(
            `Unit ${unit.unitCode} added successfully for product ${unit.productId}`,
            this.context,
          );
        }
      } catch (error) {
        this.logger.error(
          `Error processing unit ${unit.unitCode} for product ${unit.productId}`,
          error.stack,
          this.context,
          { message: error.message },
        );

        results.push({
          productId: unit.productId,
          unitCode: unit.unitCode,
          status: 'failed',
          message: error.message,
        });
      }
    }

    const response = {
      statusCode: 200,
      success: true,
      message: 'Units processed successfully',
      data: results,
    };

    this.logger.log(
      'Completed upserting all product units',
      this.context,
      response,
    );
    return response;
  }

  async getAllProductCatalogAmenities() {
    this.logger.log('Fetching all product catalog amenities', this.context);
    const result = await this.productCatalogRepo.getAll();
    this.logger.log(
      'Fetched all product catalog amenities successfully',
      this.context,
      result,
    );
    return result;
  }

  /**
   * Get product amenities with subcategory details by product code
   * Business logic: Validates product code and returns amenities with subcategory information
   */
  async getProductAmenitiesByProductCode(productCode: string): Promise<{
    statusCode: number;
    success: boolean;
    message: string;
    data: GetProductAmenitiesResponseDto | null;
  }> {
    this.logger.log(
      `Fetching product amenities for product code: ${productCode}`,
      this.context,
    );

    // Validate product code
    if (!productCode || productCode.trim() === '') {
      throw new BadRequestException('Product code is required');
    }

    // Get product amenities from data layer
    const result =
      await this.productCatalogRepo.getProductAmenitiesByProductCode(
        productCode.trim(),
      );

    if (!result) {
      throw new NotFoundException(
        `Product not found with code: ${productCode}`,
      );
    }

    this.logger.log(
      `Successfully fetched ${result.amenities.length} amenities for product: ${productCode}`,
      this.context,
    );

    return {
      statusCode: 200,
      success: true,
      message: 'Product amenities retrieved successfully',
      data: result,
    };
  }

  async getAllCabinViews() {
    this.logger.log('Fetching all cabin views', this.context);

    const result = await this.subCategoryRepo.findAllSubCategories({
      categoryCode: ['STAY_ACC_CABIN_VIEWS'],
    });

    this.logger.log('Fetched all cabin views successfully', this.context, {
      dataCount: result.data.length,
      total: result.pagination.total,
    });

    return {
      statusCode: 200,
      success: true,
      message: 'Cabin views retrieved successfully',
      data: result.data,
      pagination: result.pagination,
    };
  }

  async productAdditionalData(body: ProductMasterAdditionalDataDto) {
    const {
      productId,
      packagesCodes,
      cabinView,
      noOfBedrooms,
      noOfBathrooms,
      noOfBeds,
      noOfPeople,
    } = body;

    this.logger.log('Updating product additional data', this.context, {
      productId,
      packagesCodes,
      cabinView,
      noOfBedrooms,
      noOfBathrooms,
      noOfBeds,
    });

    // Validate product exists and is active
    const product = await this.productCatalogRepo.findById(Number(productId));
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const productAttributes = product.attributes;

    if (cabinView) {
      productAttributes.cabin_view = cabinView;
    }

    if (noOfBedrooms) {
      productAttributes.no_of_bedrooms = noOfBedrooms;
    }

    if (noOfBathrooms) {
      productAttributes.no_of_bathrooms = noOfBathrooms;
    }

    if (noOfBeds) {
      productAttributes.no_of_beds = noOfBeds;
    }

    if (noOfPeople) {
      productAttributes.people = noOfPeople;
    }

    if (packagesCodes) {
      if (!productAttributes.all_inc_package) {
        productAttributes.all_inc_package = [];
      }

      for (const code of packagesCodes) {
        if (!productAttributes.all_inc_package?.includes(code)) {
          productAttributes.all_inc_package?.push(code);
        }
      }
    }

    // Update product attributes
    await this.productCatalogRepo.updateProductBasicInfo(Number(productId), {
      attributes: productAttributes,
    });

    this.logger.log('Updated product additional data', this.context, {
      productId,
      packagesCodes,
      cabinView,
      noOfBedrooms,
      noOfBathrooms,
      noOfBeds,
    });

    return {
      statusCode: 200,
      success: true,
      message: 'Product additional data updated successfully',
      product,
    };
  }

  async uploadImages(files: Express.Multer.File[]) {
    this.logger.log('Attempting to upload images...', this.context, {
      fileCount: files?.length,
    });

    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/product-masters/${uuidv4()}.${fileExtension}`;

        this.logger.log(
          'Attempting to upload the image file...',
          this.context,
          { file: uniqueKey },
        );
        const response = await this.s3.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded the image file successfully', this.context, {
          file: fileUrl,
        });

        uploadedUrls.push(fileUrl);
      }
    }

    this.logger.log('Images uploaded successfully', this.context, {
      uploadedUrls,
    });
    return {
      success: true,
      message: 'Images uploaded successfully',
      data: {
        uploadedUrls,
      },
    };
  }

  async updateProductImages(dto: ProductCatalogMasterAddUpdateImagesDto) {
    this.logger.log(
      'Attempting to update product master images...',
      this.context,
      { dto },
    );

    // Validate product exists and is active
    const product = await this.getById(Number(dto.productId));
    const currentImages = resolveProductCatalogImages(product);
    const deletedImages = dto.deletedImages ?? [];

    let updatedImages = applyProductCatalogImageUpdate(currentImages, {
      featuredImages: dto.featuredImages,
      sleepingArrangements: dto.sleepingArrangements,
      newFeaturedUrls: dto.images,
      deletedImages,
    });

    // Delete images from S3 (parallel)
    if (deletedImages.length > 0) {
      await Promise.allSettled(
        deletedImages.map(async (entry) => {
          const imageUrl =
            typeof entry === 'string' ? entry : (entry?.url ?? '');
          try {
            const key = imageUrl.split('.amazonaws.com/')[1];

            if (!key) {
              this.logger.warn('Invalid S3 URL format', this.context, {
                imageUrl,
              });
              return;
            }

            this.logger.log('Deleting image from S3...', this.context, { key });

            await this.s3.deleteObject(key);

            this.logger.log('Deleted image successfully', this.context, {
              key,
            });
          } catch (error) {
            this.logger.log('Failed to delete image', this.context, {
              imageUrl,
              error: error.message,
            });
          }
        }),
      );
    }

    await this.productCatalogRepo.updateProductImages(
      Number(dto.productId),
      updatedImages,
    );

    const legacyProductImages = toLegacyImageUrls(updatedImages);

    return {
      success: true,
      message: 'Updated product master images successfully',
      data: {
        productImages: legacyProductImages,
        featuredImages: updatedImages.featuredImages,
        sleepingArrangements: updatedImages.sleepingArrangements,
      },
    };
  }

  async uploadProductUnitImages(files: Express.Multer.File[]) {
    return this.uploadImagesToFolder(files, 'product-units');
  }

  // Helpers functions
  private extractS3KeyFromUrl(url: string): string | null {
    try {
      if (url.includes('.amazonaws.com/'))
        return url.split('.amazonaws.com/')[1];
      if (url.startsWith('public/')) return url;
      return new URL(url).pathname.substring(1);
    } catch {
      return null;
    }
  }

  private async uploadImagesToFolder(
    files: Express.Multer.File[],
    folder: 'product-masters' | 'product-units',
  ) {
    this.logger.log('Attempting to upload images...', this.context, {
      folder,
      fileCount: files?.length || 0,
    });

    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const parts = file.originalname?.split('.') || [];
        const extension = parts[parts.length - 1] || 'jpg';
        const key = `public/catalog/${folder}/${uuidv4()}.${extension}`;

        this.logger.log('Uploading image...', this.context, { key });

        const response = await this.s3.putObject(key, file.buffer);
        uploadedUrls.push(response.url);
      }
    }

    this.logger.log('Images uploaded successfully', this.context, {
      folder,
      uploadedCount: uploadedUrls.length,
    });

    return {
      success: true,
      message: 'Images uploaded successfully',
      data: { uploadedUrls },
    };
  }
}
