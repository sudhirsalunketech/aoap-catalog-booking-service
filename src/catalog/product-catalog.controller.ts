import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { ProductCatalogService } from './product-catalog.service';
import {
  ProductCatalogMaster,
  CatalogListQueryDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Product Catalog')
@Controller('api/catalog')
export class ProductCatalogController {
  constructor(private readonly catalogService: ProductCatalogService) {}

  @Get('list')
  @ApiOperation({
    summary: 'Get filtered product catalog list',
    description:
      'Returns a paginated list of products filtered by optional search keyword, category, sub-category, or isActive flag.',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    type: String,
    description: 'Optional free-text search on name or description',
    example: 'lodging',
  })
  @ApiQuery({
    name: 'categoryId',
    required: false,
    type: Number,
    description: 'Filter by category ID',
  })
  @ApiQuery({
    name: 'subCategoryId',
    required: false,
    type: Number,
    description: 'Filter by sub-category ID',
  })
  @ApiQuery({
    name: 'isActive',
    required: false,
    type: Boolean,
    description: 'Filter by active status',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number for pagination',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of items per page',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of filtered products',
    type: [ProductCatalogMaster],
  })
  async getProductCatalogList(@Query() query: CatalogListQueryDto): Promise<{
    data: Partial<ProductCatalogMaster>[];
    total: number;
    page: number;
    limit: number;
  }> {
    return this.catalogService.getProductCatalogList(query);
  }
}
