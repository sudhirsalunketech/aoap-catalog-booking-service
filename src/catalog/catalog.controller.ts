import {
  CatalogDetailApiResponseDto,
  CATALOG_DETAIL_NOT_FOUND_EXAMPLE,
  CATALOG_DETAIL_SUCCESS_EXAMPLE,
  CreateProductDto,
  FindProductUnitsDto,
  GetProductNameListDto,
  GetUnitNameListDto,
  ProductCatalogMaster,
  ProductCatalogMasterAddUpdateImagesDto,
  ProductMasterAdditionalDataDto,
  S3Service,
  UpdateProductDto,
  UpdateProductUnitsDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { plainToInstance } from 'class-transformer';
import { v4 as uuidv4 } from 'uuid';
import { fileUploadConfig } from '../config/config';

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { validate } from 'class-validator';
import {
  type AuthenticatedStaffRequest,
  resolveStaffIdFromRequest,
} from '../common/auth-request.util';
import { ProductCatalogService } from './catalog.service';

@ApiTags('Product Catalog')
@Controller('/catalog')
export class ProductCatalogController {
  constructor(
    private readonly catalogService: ProductCatalogService,
    private readonly s3Service: S3Service,
  ) {}

  @Get('list')
  @ApiOperation({
    summary: 'Get product catalog list (filtered or unfiltered)',
    description:
      'Returns all active products by default. You can filter by category, subcategory, or search keywords. Supports sorting and pagination using either page or offset.',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    description: 'Filter by category name (e.g. Lodging, RV)',
  })
  @ApiQuery({
    name: 'subCategory',
    required: false,
    type: String,
    description: 'Filter by subcategory name',
  })
  @ApiQuery({
    name: 'productCode',
    required: false,
    type: String,
    description: 'Filter by productCode',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search keyword for product name/description',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of records per page (default: 10)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'offset',
    required: false,
    type: Number,
    description:
      'Number of records to skip (alternative to page-based pagination). If provided, overrides the page parameter.',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    enum: [
      'name',
      'description',
      'price',
      'createdAt',
      'updatedAt',
      'productId',
      'productCode',
      'category',
      'subCategory',
      'date',
    ],
    description:
      'Sort by any column (default: date). Examples: name, price, createdAt, category, etc.',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    type: String,
    enum: ['ASC', 'DESC'],
    description: 'Sort order (ASC or DESC, default: DESC)',
  })
  @ApiResponse({
    status: 200,
    description: 'Product catalog list with pagination and filters',
    type: [ProductCatalogMaster],
  })
  async getFilteredCatalog(
    @Query('category') category?: string,
    @Query('subCategory') subCategory?: string,
    @Query('productCode') productCode?: string,
    @Query('search') search?: string,
    @Query('limit') limit = 10,
    @Query('page') page?: number,
    @Query('offset') offset?: number,
    @Query('sortBy')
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
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    return this.catalogService.getFilteredCatalog(
      category,
      subCategory,
      productCode,
      search,
      limit,
      page,
      offset,
      sortBy,
      sortOrder,
    );
  }

  @Get('basic-info')
  @ApiOperation({
    summary: 'Get basic info of active products (paginated)',
    description: 'Returns product list with limit and offset pagination',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of records to fetch (default: 10)',
  })
  @ApiQuery({
    name: 'offset',
    required: false,
    type: Number,
    description: 'Offset for pagination (default: 0)',
  })
  async getProductBasicInfo(
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return await this.catalogService.productBasicInfo(limit, offset);
  }

  @Get('products/code-name')
  @ApiOperation({
    summary: 'Get list of products (code and name only)',
    description:
      'Returns active products with only productId, productCode and productName. Intended for dropdowns and selectors.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of products with code and name',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productId: { type: 'number', example: 101 },
          productCode: {
            type: 'string',
            example: 'STAY_CABINS_BLUE_DUPLEX_D',
          },
          productName: {
            type: 'string',
            example: 'Blue Duplex Cabin',
          },
        },
      },
    },
  })
  async getProductCodeNameList() {
    return this.catalogService.getProductCodeNameList();
  }

  @Get('products/list')
  @ApiOperation({
    summary: 'Get product list (name only)',
    description:
      'Returns a lightweight product list with only productId, productCode and name. ' +
      'Wrapped in `{ status, message, data }`. Defaults to active records. ' +
      'Supports filtering by category, subcategory, status, search, page and limit.',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    isArray: true,
    description:
      'Filter by category code(s). Single value, comma-separated, or repeated param (e.g. STAY or STAY,ACTIVITY)',
  })
  @ApiQuery({
    name: 'subCategory',
    required: false,
    type: String,
    isArray: true,
    description:
      'Filter by subcategory code(s). Single value, comma-separated, or repeated param (e.g. STAY_CABINS or STAY_CABINS,STAY_RV)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['active', 'inactive', 'all'],
    description: 'Filter by active status (default: active)',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search by product name',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number. Only applied when limit is sent in the request.',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Records per page. Omit to return all matching records.',
  })
  @ApiResponse({
    status: 200,
    description: 'Product list wrapped in status, message, data envelope',
  })
  async getProductNameList(@Query() dto: GetProductNameListDto) {
    return this.catalogService.getProductNameList(dto);
  }

  @Get('units/list')
  @ApiOperation({
    summary: 'Get unit list (name only)',
    description:
      'Returns a lightweight unit list with only unitId and name. ' +
      'Wrapped in `{ status, message, data }`. Defaults to active records. ' +
      'Supports filtering by product code, category, subcategory, status, search, page and limit.',
  })
  @ApiQuery({
    name: 'productCode',
    required: false,
    type: String,
    isArray: true,
    description:
      'Filter by product code(s). Single value, comma-separated, or repeated param',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    isArray: true,
    description:
      'Filter by category code(s). Single value, comma-separated, or repeated param (e.g. STAY or STAY,ACTIVITY)',
  })
  @ApiQuery({
    name: 'subCategory',
    required: false,
    type: String,
    isArray: true,
    description:
      'Filter by subcategory code(s). Single value, comma-separated, or repeated param (e.g. STAY_CABINS or STAY_CABINS,STAY_RV)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['active', 'inactive', 'all'],
    description: 'Filter by active status (default: active)',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search by unit name',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (use with limit)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Records per page (omit to return all records)',
  })
  @ApiResponse({
    status: 200,
    description: 'Unit list wrapped in status, message, data envelope',
  })
  async getUnitNameList(@Query() dto: GetUnitNameListDto) {
    return this.catalogService.getUnitNameList(dto);
  }

  @Get('detail/:id')
  @ApiOperation({
    summary: 'Get catalog product details',
    description:
      'Returns catalog detail wrapped in `{ status, message, data }`. ' +
      'When the product ID is missing or invalid, or no active catalog exists for that ID, `status` is false and `data` is null.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Catalog product ID',
    example: 101,
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog detail envelope',
    type: CatalogDetailApiResponseDto,
    examples: {
      success: {
        summary: 'Catalog found',
        value: CATALOG_DETAIL_SUCCESS_EXAMPLE,
      },
      notFound: {
        summary: 'Catalog not found',
        value: CATALOG_DETAIL_NOT_FOUND_EXAMPLE,
      },
    },
  })
  async getProductDetail(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CatalogDetailApiResponseDto> {
    return this.catalogService.getProductDetail(id);
  }

  @Get('units')
  @ApiOperation({
    summary: 'Get list of units with optional filters',
    description:
      'Returns flat list of units (unitCode, unitName) with productId and productName. Supports optional filters by productId, unitCode and unitName.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of units with product mapping',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productId: { type: 'number', example: 3 },
          productName: { type: 'string', example: 'Trackside Bunk House' },
          unitId: { type: 'number', example: 12 },
          unitCode: { type: 'string', example: 'A3' },
          unitName: { type: 'string', example: 'Unit A3' },
          unitStatus: { type: 'string', example: 'available' },
        },
      },
    },
  })
  async getUnits(@Query() dto: FindProductUnitsDto) {
    return this.catalogService.getProductUnits(dto);
  }

  @Post('units')
  @ApiOperation({ summary: 'Create/Update/Delete product-unit mappings' })
  async upsertProductCatalogUnits(@Body() dto: UpdateProductUnitsDto) {
    return await this.catalogService.updateProductCatalogUnits(dto);
  }

  @Post('basic-info')
  @ApiOperation({ summary: 'Create product without images' })
  @ApiBody({
    description: 'Basic product creation',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Luxury Villa' },
        productCode: { type: 'string', example: 'STAY_CABINS_A6' }, // 🆕 Added
        title: { type: 'string', example: 'Luxury Beach Villa' },
        description: {
          type: 'string',
          example: 'Beautiful villa with sea view',
        },
        overview: {
          type: 'string',
          example: 'This villa is located near the beach.',
        },
        propertyId: { type: 'number', example: 1 },
        categoryId: { type: 'number', example: 5 },
        subCategoryId: { type: 'number', example: 2 },
        attributes: {
          type: 'object',
          example: { size: '2000 sqft', rooms: 3 },
        },
      },
      required: [
        'name',
        'productCode',
        'propertyId',
        'categoryId',
        'subCategoryId',
      ],
    },
  })
  async createBasic(@Body() body: any) {
    const dto = plainToInstance(CreateProductDto, {
      ...body,
      productCode: body.productCode,
      propertyId: Number(body.propertyId),
      categoryId: Number(body.categoryId),
      subCategoryId: Number(body.subCategoryId),
      images: [],
    });

    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    const createdProduct = await this.catalogService.createProduct(dto);

    return {
      success: true,
      message: 'Product created successfully (no images)',
      product: createdProduct,
    };
  }

  @Patch('basic-info/:id')
  @ApiOperation({ summary: 'Update basic product information (no images)' })
  @ApiBody({
    description: 'Basic product update (no images)',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Updated Luxury Villa' },
        productCode: { type: 'string', example: 'STAY_CABINS_A6' },
        title: { type: 'string', example: 'Updated Beach Villa' },
        description: {
          type: 'string',
          example: 'Updated description for the luxury villa',
        },
        overview: {
          type: 'string',
          example: 'Updated villa overview information',
        },
        propertyId: { type: 'number', example: 1 },
        categoryId: { type: 'number', example: 5 },
        subCategoryId: { type: 'number', example: 2 },
        attributes: {
          type: 'object',
          example: { size: '2200 sqft', rooms: 4 },
        },
      },
      required: [
        'name',
        'productCode',
        'propertyId',
        'categoryId',
        'subCategoryId',
      ],
    },
  })
  async updateBasicInfo(@Param('id') id: number, @Body() body: any) {
    const dto = plainToInstance(UpdateProductDto, {
      ...body,
      productCode: body.productCode,
      propertyId: Number(body.propertyId),
      categoryId: Number(body.categoryId),
      subCategoryId: Number(body.subCategoryId),
    });

    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    const updatedProduct = await this.catalogService.updateProductBasicInfo(
      id,
      dto,
    );

    return {
      success: true,
      message: 'Product updated successfully (basic info only)',
      product: updatedProduct,
    };
  }

  @Patch('images')
  @UseInterceptors(FilesInterceptor('images', fileUploadConfig.maxImages))
  @ApiOperation({ summary: 'Upload and append images to existing product' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productId: { type: 'number', example: 1 },
        updatedBy: { type: 'string', example: 'admin_user' },
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Images uploaded successfully' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async uploadImages(
    @Body('productId') productId: number,
    @Body('updatedBy') updatedBy: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (!productId) {
      throw new BadRequestException('productId is required');
    }

    if (!files?.length) {
      throw new BadRequestException('No images uploaded');
    }

    const uploadedUrls: string[] = [];

    // Upload each file to S3
    for (const file of files) {
      const originalName = file.originalname;
      const fileExtension = originalName.split('.').pop(); // get file extension
      const uniqueKey = `public/catalog/${uuidv4()}.${fileExtension}`;
      const s3ImgUrl = await this.s3Service.putObject(uniqueKey, file.buffer);
      uploadedUrls.push(s3ImgUrl.url);
    }

    // Add images in DB
    const updatedProduct = await this.catalogService.addProductImages(
      productId,
      uploadedUrls,
      updatedBy,
    );

    return {
      success: true,
      message: 'Images uploaded successfully',
      totalImages: updatedProduct.images.length,
      images: updatedProduct.images,
    };
  }

  // Upload Images and return the URLs
  @Post('upload/images')
  @ApiBearerAuth('JWT-auth')
  @UseInterceptors(FilesInterceptor('images', fileUploadConfig.maxImages))
  @ApiOperation({
    summary: 'Upload images to s3 bucket',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 200, description: 'Images uploaded successfully' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async uploadProductImages(
    @Req() req: AuthenticatedStaffRequest,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    resolveStaffIdFromRequest(req);
    return await this.catalogService.uploadImages(files);
  }

  @Post('units/upload/images')
  @ApiBearerAuth('JWT-auth')
  @UseInterceptors(FilesInterceptor('images', fileUploadConfig.maxImages))
  @ApiOperation({
    summary: 'Upload product unit images to S3',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Unit images uploaded successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async uploadProductUnitImages(
    @Req() req: AuthenticatedStaffRequest,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    resolveStaffIdFromRequest(req);
    return this.catalogService.uploadProductUnitImages(files);
  }

  // Update product images - delete and update new images
  @Put('images')
  @ApiOperation({ summary: 'Update product images' })
  async updateProductImages(
    @Body() dto: ProductCatalogMasterAddUpdateImagesDto,
  ) {
    return await this.catalogService.updateProductImages(dto);
  }

  // Soft Delete Product (Deactivate)

  @Delete('images')
  @ApiOperation({ summary: 'Delete a specific product image' })
  @ApiBody({
    schema: {
      example: {
        productId: 1,
        imageUrl: 'https://domain/entity/folder/sample-image.webp',
        updatedBy: 'admin_user',
        updatedAt: '2025-10-15T11:00:00Z',
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Image deleted successfully.' })
  @ApiResponse({ status: 404, description: 'Product or image not found' })
  async deleteImage(
    @Body('productId') productId: number,
    @Body('imageUrl') imageUrl: string,
    @Body('updatedBy') updatedBy: string,
    @Body('updatedAt') updatedAt: string,
  ) {
    if (!productId || !imageUrl) {
      throw new BadRequestException('productId and imageUrl are required');
    }

    return await this.catalogService.deleteProductImage(
      productId,
      imageUrl,
      updatedBy,
      updatedAt,
    );
  }

  @Post('publish')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update only the publish status of a product',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({
    description: 'Pass productId and publish value (true/false)',
    schema: {
      type: 'object',
      properties: {
        productId: { type: 'number', example: 5 },
        publish: { type: 'boolean', example: true },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updatePublish(
    @Req() req: AuthenticatedStaffRequest,
    @Body() body: any,
  ) {
    const staffId = resolveStaffIdFromRequest(req);
    const { productId, publish } = body;

    if (!productId || publish === undefined) {
      throw new BadRequestException('productId and publish value are required');
    }

    return await this.catalogService.updateProductPublishStatus(
      Number(productId),
      Boolean(publish),
      staffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Soft delete (deactivate) a product',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    example: 101,
    description: 'Product ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Product deactivated successfully',
    schema: {
      example: {
        message: 'Product deactivated successfully',
        product: {
          productId: 101,
          name: 'Luxury Villa',
          isActive: false,
          updatedBy: 'admin',
          updatedAt: '2025-10-14T10:30:00.000Z',
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async softDelete(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const staffId = resolveStaffIdFromRequest(req);
    return this.catalogService.updateProductStatus(id, false, staffId);
  }
  // 🔄 Restore Product (Activate)
  @Patch('restore/:id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Restore (activate) a soft-deleted product',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    example: 101,
    description: 'Product ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Product restored successfully',
    schema: {
      example: {
        message: 'Product restored successfully',
        product: {
          productId: 101,
          name: 'Luxury Villa',
          isActive: true,
          updatedBy: 'admin',
          updatedAt: '2025-10-14T10:35:00.000Z',
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async restore(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const staffId = resolveStaffIdFromRequest(req);
    return this.catalogService.updateProductStatus(id, true, staffId);
  }

  @Post('product-amenities')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create/Update/Delete product-amenity mapping',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productId: { type: 'number', example: 10 },
          amenityId: { type: 'number', example: 6 },
        },
        required: ['productId', 'amenityId'],
      },
      example: [
        { productId: 10, amenityId: 6 },
        { productId: 10, amenityId: 3 },
        { productId: 10, amenityId: 1 },
      ],
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async upsertProductAmenities(
    @Req() req: AuthenticatedStaffRequest,
    @Body() body: { productId: number; amenityId: number }[],
  ) {
    resolveStaffIdFromRequest(req);

    // 1️⃣ Validate input
    if (!Array.isArray(body) || body.length === 0) {
      throw new BadRequestException('Request body must be a non-empty array');
    }

    // 2️⃣ Call service
    const result =
      await this.catalogService.upsertProductCatalogAmenities(body);

    // 3️⃣ Calculate totals
    const total = result.data.length;
    const failed = result.data.filter((r) => r.status === 'failed').length;
    const success = total - failed;

    // 4️⃣ Determine HTTP status
    let statusCode: number;
    let successFlag: boolean;
    let message: string;

    if (failed === total) {
      // all failed
      statusCode = HttpStatus.BAD_REQUEST;
      successFlag = false;
      message = 'All product-amenity updates failed';
    } else if (failed > 0) {
      // partial success
      statusCode = 207; // HttpStatus.MULTI_STATUS
      successFlag = false;
      message = 'Some product-amenity updates failed';
    } else {
      // all success
      statusCode = HttpStatus.OK;
      successFlag = true;
      message = 'All product-amenity mappings updated successfully';
    }

    // 5️⃣ Return formatted response
    return {
      statusCode,
      success: successFlag,
      message,
      data: result.data, // service returns { status, added, kept, deleted, total, data }
    };
  }

  @Post('product-units')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create/Update/Delete product-unit mappings',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        units: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              productId: { type: 'number', example: 10 },
              unitCode: { type: 'string', example: 'U001' },
              status: { type: 'string', example: 'maintenance' },
              location: { type: 'object', example: { floor: '2', wing: 'A' } },
              name: { type: 'string', example: 'Deluxe Room' },
              isActive: { type: 'boolean', example: true },
            },
            required: ['productId', 'unitCode', 'status'],
          },
          example: [
            {
              productId: 10,
              unitCode: 'U001',
              status: 'maintenance',
              location: { floor: '2' },
              name: 'Deluxe Room',
              isActive: true,
            },
          ],
        },
        actionName: { type: 'string', example: 'admin' },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async upsertProductAmenitiesAndUnits(
    @Req() req: AuthenticatedStaffRequest,
    @Body()
    body: {
      amenities?: { productId: number; amenityId: number }[];
      units?: {
        productId: number;
        unitCode: string;
        status: string;
        location?: Record<string, any>;
        name?: string;
        isActive?: boolean;
      }[];
      actionName?: string;
    },
  ) {
    const staffId = resolveStaffIdFromRequest(req);
    const { units = [], actionName } = body;

    if (!units.length) {
      throw new BadRequestException(
        'Request body must include at least amenities or units array',
      );
    }

    const responses: any = {};

    if (units.length > 0) {
      responses.units = await this.catalogService.upsertProductCatalogUnits(
        units,
        actionName ?? staffId,
      );
    }

    return {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Product units processed successfully',
      data: responses,
    };
  }

  @Get('product-amenities')
  @ApiOperation({ summary: 'Get all product-amenity mappings' })
  async getAllProductAmenities() {
    return await this.catalogService.getAllProductCatalogAmenities();
  }

  @Get('product-amenities/:productCode')
  @ApiOperation({
    summary: 'Get product amenities with subcategory details by product code',
    description:
      'Returns product amenities with their subcategory details. Flow: productCode -> productId -> amenities -> amenityId (subCategoryId) -> subCategory details',
  })
  @ApiParam({
    name: 'productCode',
    description: 'Product code to get amenities for',
    example: 'STAY_CABINS_BLUE_DUPLEX_D',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description:
      'Product amenities with subcategory details retrieved successfully',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 200 },
        success: { type: 'boolean', example: true },
        message: {
          type: 'string',
          example: 'Product amenities retrieved successfully',
        },
        data: {
          type: 'object',
          properties: {
            productId: { type: 'number', example: 123 },
            productCode: {
              type: 'string',
              example: 'STAY_CABINS_BLUE_DUPLEX_D',
            },
            productName: { type: 'string', example: 'Blue Duplex Cabin' },
            amenities: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  amenityId: { type: 'number', example: 1 },
                  productId: { type: 'number', example: 123 },
                  subCategory: {
                    type: 'object',
                    properties: {
                      subCategoryId: { type: 'number', example: 1 },
                      categoryId: { type: 'number', example: 1 },
                      code: { type: 'string', example: 'WIFI' },
                      name: { type: 'string', example: 'WiFi' },
                      description: {
                        type: 'string',
                        example: 'Free WiFi available',
                        nullable: true,
                      },
                      isActive: { type: 'boolean', example: true },
                      isSystemDefined: { type: 'boolean', example: false },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Product not found',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 404 },
        message: {
          type: 'string',
          example: 'Product not found with code: STAY_CABINS_BLUE_DUPLEX_D',
        },
        error: { type: 'string', example: 'Not Found' },
      },
    },
  })
  async getProductAmenitiesByCode(@Param('productCode') productCode: string) {
    return await this.catalogService.getProductAmenitiesByProductCode(
      productCode,
    );
  }

  @Get('cabin-views')
  @ApiOperation({ summary: 'Get all cabin views' })
  async getCabinViews() {
    return await this.catalogService.getAllCabinViews();
  }

  @Post('product-additional-data')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create/Update product additional data',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async productAdditionalData(
    @Req() req: AuthenticatedStaffRequest,
    @Body()
    body: ProductMasterAdditionalDataDto,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.catalogService.productAdditionalData(body);
  }
}
