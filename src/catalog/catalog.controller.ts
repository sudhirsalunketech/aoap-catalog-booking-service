import {
  CreateProductDto,
  ProductCatalogModule,
  S3Service,
  UpdateProductDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  async getProductDetail(@Param('id') id: number) {
    return this.catalogService.getProductDetail(id);
  }

  @Get('dropdown')
  async getSubCategoriesDropdown() {
    return await this.catalogService.getSubCategories();
  }

  @Get('subcategories')
  async getCategoriesDropdown() {
    return await this.catalogService.getActiveCategories();
  }

  @Post()
  @UseInterceptors(FilesInterceptor('images', 10)) // accept max 10 files
  @ApiOperation({ summary: 'Create a new product' })
  @ApiConsumes('multipart/form-data')
  // @UseGuards(AuthGuard('jwt')) // require JWT
  //@ApiBearerAuth('JWT-auth')
  @ApiBody({
    description: 'Create Product with images upload',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Luxury Villa' },
        description: {
          type: 'string',
          example: 'Beautiful villa with sea view',
        },
        propertyId: { type: 'number', example: 1 },
        subCategoryId: { type: 'number', example: 2 },
        title: { type: 'string', example: 'Luxury Beach Villa' },
        overview: {
          type: 'string',
          example: 'This villa is located near the beach.',
        },
        attributes: {
          type: 'object',
          example: { size: '2000 sqft', rooms: 3 },
        },
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  async create(
    @Body() body: any,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    // 1️⃣ Convert form-data fields to proper DTO types
    const dto = plainToInstance(CreateProductDto, {
      ...body,
      propertyId: Number(body.propertyId),
      subCategoryId: Number(body.subCategoryId),
    });

    // 2️⃣ Validate DTO
    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    // 3️⃣ Upload files to S3 (if any)
    const uploadedUrls: string[] = [];
    const bucketName = process.env.AWS_S3_BUCKET;
    const region = process.env.AWS_REGION;

    if (files && files.length > 0) {
      for (const file of files) {
        const uniqueKey = `public/catalog/${Date.now()}-${file.originalname}`;

        // Upload to S3
        await this.s3Service.putObject(uniqueKey, file.buffer);

        // Construct public URL
        const fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${uniqueKey}`;
        uploadedUrls.push(fileUrl);
      }
    }

    // 4️⃣ Attach uploaded image URLs to DTO
    dto.images = uploadedUrls;

    // 5️⃣ Call service to create product
    const createdProduct = await this.catalogService.createProduct(dto);

    return {
      message: 'Product created successfully',
      product: createdProduct,
    };
  }

  @Patch(':id')
  @UseInterceptors(FilesInterceptor('files'))
  @ApiOperation({
    summary: 'Update product details with optional image uploads',
  })
  @ApiConsumes('multipart/form-data')
  @ApiParam({ name: 'id', type: 'string', description: 'Product ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Luxury Villa AOAP' },
        description: { type: 'string', example: 'A modern sea-facing villa' },
        propertyId: { type: 'number', example: 101 },
        subCategoryId: { type: 'number', example: 5 },
        isActive: { type: 'boolean', example: true },
        existingImages: {
          type: 'string',
          description: 'JSON array of existing image URLs',
        },
        updatedBy: { type: 'string', example: 'adminUser' },
        updatedAt: {
          type: 'string',
          format: 'date-time',
          example: '2025-10-14T08:30:00Z',
        },
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  async updateProduct(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() body: any,
  ) {
    const cleanedBody = this.cleanDto(body);

    // ✅ Convert and sanitize multipart form-data fields
    const dto = plainToInstance(UpdateProductDto, {
      ...cleanedBody,
      propertyId: body.propertyId ? Number(body.propertyId) : undefined,
      subCategoryId: body.subCategoryId
        ? Number(body.subCategoryId)
        : undefined,
      isActive: body.isActive === 'true',
      updatedAt: body.updatedAt ? new Date(body.updatedAt) : undefined,
      updatedBy: body.updatedBy ?? 'system',
      existingImages: this.tryParseJSON(body.existingImages),
    });

    // if ('images' in dto) {
    //   const images = dto.images;

    //   if (typeof images === 'string') {
    //     if (images === '') {
    //       delete dto.images; // remove empty string
    //     } else {
    //       dto.images = [images]; // convert single image string → array
    //     }
    //   } else if (Array.isArray(images) && images.length === 0) {
    //     delete dto.images; // remove empty array
    //   }
    // }

    // ✅ Validate DTO
    const errors = await validate(dto);
    if (errors.length > 0) throw new BadRequestException(errors);

    // ✅ Upload new images (if any)
    const uploadedUrls: string[] = [];
    const bucketName = process.env.AWS_S3_BUCKET;
    const region = process.env.AWS_REGION;

    if (files?.length && files.length > 0) {
      for (const file of files) {
        const uniqueKey = `public/catalog/${Date.now()}-${file.originalname}`;
        await this.s3Service.putObject(
          uniqueKey,
          file.buffer,
          bucketName,
          true,
        );
        const fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${uniqueKey}`;

        uploadedUrls.push(fileUrl);
      }
    }

    // ✅ Merge existing + new images
    let mergedImages: string[] = [];
    if (dto.existingImages) {
      mergedImages = [...dto.existingImages, ...uploadedUrls];
    } else {
      mergedImages = uploadedUrls;
    }

    if (mergedImages.length > 0) {
      dto.images = mergedImages;
    }

    // ✅ Call service layer to persist changes
    const updatedProduct = await this.catalogService.updateProduct(
      Number(id),
      dto,
    );

    return {
      message: 'Product updated successfully',
      product: updatedProduct,
    };
  }

  // 🗑️ Soft Delete Product (Deactivate)
  @Delete(':id')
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

  private cleanDto<T extends Record<string, any>>(obj: T): T {
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (
        val !== undefined &&
        val !== null &&
        val !== '' &&
        !(Array.isArray(val) && val.length === 0)
      ) {
        cleaned[key] = val;
      }
    }
    return cleaned;
  }

  private tryParseJSON(value: any): any {
    try {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
          return JSON.parse(trimmed);
        }
      }
    } catch {
      // ignore parse errors, just return original
    }
    return value;
  }
}
