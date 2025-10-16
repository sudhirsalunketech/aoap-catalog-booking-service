import {
  CreateProductDto,
  DeleteProductAmenityDto,
  ProductCatalogModule,
  S3Service,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FilesInterceptor } from '@nestjs/platform-express';
import { plainToInstance } from 'class-transformer';
import { v4 as uuidv4 } from 'uuid';
import { fileUploadConfig } from '../config/config'; // <-- import the config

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
import { ProductCatalogService } from './catalog.service';

@ApiTags('Product Catalog')
@Controller('/catalog')
export class ProductCatalogController {
  private maxImages: number;
  constructor(
    private readonly catalogService: ProductCatalogService,
    private readonly s3Service: S3Service,
  ) {}

  @Get('list')
  @ApiOperation({
    summary: 'Get product catalog list (filtered or unfiltered)',
    description:
      'Returns all active products by default. You can filter by category, subcategory, or search keywords. Supports sorting and pagination.',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    description: 'Filter by category name (e.g. lodging, rv)',
  })
  @ApiQuery({
    name: 'subCategory',
    required: false,
    type: String,
    description: 'Filter by subcategory name',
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
    name: 'offset',
    required: false,
    type: Number,
    description: 'Pagination offset (default: 0)',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    enum: ['name', 'date'],
    description: 'Sort by name, or date (default: date)',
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
    description: 'Product catalog list with optional filters applied',
    type: [ProductCatalogModule],
  })
  async getFilteredCatalog(
    @Query('category') category?: string,
    @Query('subCategory') subCategory?: string,
    @Query('search') search?: string,
    @Query('limit') limit = 10,
    @Query('offset') offset = 0,
    @Query('sortBy') sortBy: 'name' | 'date' = 'date',
    @Query('sortOrder') sortOrder: 'ASC' | 'DESC' = 'DESC',
  ) {
    return this.catalogService.getFilteredCatalog(
      category,
      subCategory,
      search,
      limit,
      offset,
      sortBy,
      sortOrder,
    );
  }

  @Get('detail/:id')
  @ApiOperation({ summary: 'Get catalog product details' })
  async getProductDetail(@Param('id') id: number) {
    return this.catalogService.getProductDetail(id);
  }

  @Get('subCategories')
  @ApiOperation({
    summary: 'Get active subcategories (optionally filtered by category ID)',
  })
  @ApiQuery({
    name: 'categoryId',
    required: false,
    type: Number,
    description: 'Optional category ID',
  })
  async getSubCategoriesDropdown(@Query('categoryId') categoryId?: number) {
    return await this.catalogService.getSubCategories(categoryId);
  }

  @Get('amenities')
  @ApiOperation({ summary: 'Get all active property amenities' })
  async getActiveAmenities() {
    return await this.catalogService.getActiveAmenities();
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get all active categories' })
  async getCategoriesDropdown() {
    return await this.catalogService.getActiveCategories();
  }

  // @Post()
  // @UseInterceptors(FilesInterceptor('images', 10)) // accept max 10 files
  // @ApiOperation({ summary: 'Create a new product' })
  // @ApiConsumes('multipart/form-data')
  // // @UseGuards(AuthGuard('jwt')) // require JWT
  // //@ApiBearerAuth('JWT-auth')
  // @ApiBody({
  //   description: 'Create Product with images upload',
  //   schema: {
  //     type: 'object',
  //     properties: {
  //       name: { type: 'string', example: 'Luxury Villa' },
  //       description: {
  //         type: 'string',
  //         example: 'Beautiful villa with sea view',
  //       },
  //       propertyId: { type: 'number', example: 1 },
  //       subCategoryId: { type: 'number', example: 2 },
  //       title: { type: 'string', example: 'Luxury Beach Villa' },
  //       overview: {
  //         type: 'string',
  //         example: 'This villa is located near the beach.',
  //       },
  //       attributes: {
  //         type: 'object',
  //         example: { size: '2000 sqft', rooms: 3 },
  //       },
  //       images: {
  //         type: 'array',
  //         items: { type: 'string', format: 'binary' },
  //       },
  //     },
  //   },
  // })
  // async create(
  //   @Body() body: any,
  //   @UploadedFiles() files: Express.Multer.File[],
  // ) {
  //   // 1️⃣ Convert form-data fields to proper DTO types
  //   const dto = plainToInstance(CreateProductDto, {
  //     ...body,
  //     propertyId: Number(body.propertyId),
  //     subCategoryId: Number(body.subCategoryId),
  //   });

  //   // 2️⃣ Validate DTO
  //   const errors = await validate(dto);
  //   if (errors.length > 0) {
  //     throw new BadRequestException(errors);
  //   }

  //   // 3️⃣ Upload files to S3 (if any)
  //   const uploadedUrls: string[] = [];
  //   const bucketName = process.env.AWS_S3_BUCKET;
  //   const region = process.env.AWS_REGION;

  //   if (files && files.length > 0) {
  //     for (const file of files) {
  //       const uniqueKey = `public/catalog/${Date.now()}-${file.originalname}`;

  //       // Upload to S3
  //       await this.s3Service.putObject(uniqueKey, file.buffer);

  //       // Construct public URL
  //       const fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${uniqueKey}`;
  //       uploadedUrls.push(fileUrl);
  //     }
  //   }

  //   // 4️⃣ Attach uploaded image URLs to DTO
  //   dto.images = uploadedUrls;

  //   // 5️⃣ Call service to create product
  //   const createdProduct = await this.catalogService.createProduct(dto);

  //   return {
  //     message: 'Product created successfully',
  //     product: createdProduct,
  //   };
  // }

  @Post('basicInfo')
  @ApiOperation({ summary: 'Create product without images' })
  @ApiBody({
    description: 'Basic product creation',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Luxury Villa' },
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
        subCategoryId: { type: 'number', example: 2 },
        attributes: {
          type: 'object',
          example: { size: '2000 sqft', rooms: 3 },
        },
      },
    },
  })
  async createBasic(@Body() body: any) {
    const dto = plainToInstance(CreateProductDto, {
      ...body,
      propertyId: Number(body.propertyId),
      subCategoryId: Number(body.subCategoryId),
      images: [],
    });

    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    const createdProduct = await this.catalogService.createProduct(dto);

    return {
      message: 'Product created successfully (no images)',
      product: createdProduct,
    };
  }

  private async deleteRemovedImages(deletedImages?: string[]) {
    if (!deletedImages?.length) return;
    const bucket = process.env.AWS_S3_BUCKET;

    for (const url of deletedImages) {
      const key = url.split('.amazonaws.com/')[1];
      if (key) await this.s3Service.deleteObject(key, bucket);
    }
  }

  @Patch('images')
  // @UseGuards(AuthGuard('jwt'))
  // @ApiBearerAuth('JWT-auth')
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

    const bucketName = process.env.AWS_S3_BUCKET;
    const uploadedUrls: string[] = [];

    // Upload each file to S3
    for (const file of files) {
      const originalName = file.originalname;
      const fileExtension = originalName.split('.').pop(); // get file extension

      // 🧹 Sanitize filename: remove spaces & special chars
      const baseName = originalName
        .replace(/\.[^/.]+$/, '') // remove extension
        .replace(/[^a-zA-Z0-9 ]/g, '') // remove special chars except spaces
        .replace(/\s+(\w)/g, (_, c) => c.toUpperCase()) // convert spaces to camelCase
        .replace(/^\w/, (c) => c.toLowerCase()); // lowercase first letter

      const uniqueKey = `public/catalog/${baseName}-${uuidv4()}.${fileExtension}`;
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
      message: 'Images uploaded successfully',
      totalImages: updatedProduct.images.length,
      images: updatedProduct.images,
    };
  }

  // Soft Delete Product (Deactivate)

  @Delete('images')
  // @UseGuards(AuthGuard('jwt'))
  // @ApiBearerAuth('JWT-auth')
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
  // @UseGuards(AuthGuard('jwt'))
  // @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update only the publish status of a product' })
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
  async updatePublish(@Body() body: any) {
    const { productId, publish } = body;

    if (!productId || publish === undefined) {
      throw new BadRequestException('productId and publish value are required');
    }

    return await this.catalogService.updateProductPublishStatus(
      Number(productId),
      Boolean(publish),
    );
  }

  @Delete(':id')
  // @UseGuards(AuthGuard('jwt'))
  // @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Soft delete (deactivate) a product' })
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
  // @UseGuards(AuthGuard('jwt')) // ✅ enable when JWT is ready
  // @ApiBearerAuth('JWT-auth')
  async softDelete(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.updateProductStatus(id, false, '1'); // TODO: replace 'admin' with actual user
  }
  // 🔄 Restore Product (Activate)
  @Patch(':id/restore')
  @ApiOperation({ summary: 'Restore (activate) a soft-deleted product' })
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
  // @UseGuards(AuthGuard('jwt'))
  // @ApiBearerAuth('JWT-auth')
  async restore(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.updateProductStatus(id, true, '1'); // TODO: replace 'admin' with actual user
  }

  @Post('productAmenities')
  @ApiOperation({ summary: 'Create product-amenity mapping' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productId: { type: 'number', example: 101 },
        amenityId: { type: 'number', example: 6 },
      },
      required: ['productId', 'amenityId'],
    },
  })
  async createProductAmenity(@Body() body: any) {
    return await this.catalogService.createProductCatalogAmenity(body);
  }

  @Put('productAmenities')
  @ApiOperation({ summary: 'Update product-amenity mapping' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productId: { type: 'number', example: 101 },
        amenityId: { type: 'number', example: 6 },
        isActive: { type: 'boolean', example: true },
      },
      required: ['productId', 'amenityId'],
    },
  })
  async updateProductAmenity(@Body() body: any) {
    return await this.catalogService.updateProductCatalogAmenity(body);
  }

  @Delete('productAmenities')
  @ApiOperation({ summary: 'Delete product-amenity mapping' })
  @ApiBody({ type: DeleteProductAmenityDto })
  async deleteProductAmenity(@Body() dto: DeleteProductAmenityDto) {
    console.log('Received body:', dto);
    const { productId, amenityId } = dto;
    return this.catalogService.deleteProductCatalogAmenity(
      productId,
      amenityId,
    );
  }

  @Get('productAmenities')
  @ApiOperation({ summary: 'Get all product-amenity mappings' })
  async getAllProductAmenities() {
    return await this.catalogService.getAllProductCatalogAmenities();
  }
}
