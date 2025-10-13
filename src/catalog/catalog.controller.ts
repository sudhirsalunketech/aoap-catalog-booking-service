import {
  CreateProductDto,
  ProductCatalogModule,
  UpdateProductDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ProductCatalogService } from './catalog.service';

@ApiTags('Product Catalog')
@Controller('api/catalog')
export class ProductCatalogController {
  constructor(private readonly catalogService: ProductCatalogService) {}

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
  @UseInterceptors(FilesInterceptor('images', 10)) // accept up to 10 files in 'images'
  async create(
    @Body() dto: CreateProductDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.catalogService.createProduct(dto, files);
  }

  @Put(':id')
  @UseInterceptors(FilesInterceptor('images', 10))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.catalogService.updateProduct(id, dto, files);
  }

  @Delete(':id')
  async softDelete(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.softDeleteProduct(id);
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.getById(id);
  }
}
