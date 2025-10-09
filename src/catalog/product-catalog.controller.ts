// product-catalog.controller.ts
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { ProductCatalogService } from './product-catalog.service';
import { CatalogListQueryDto } from '@aoap/aoap-data-layer';

@ApiTags('Product Catalog')
@Controller('api/catalog')
export class ProductCatalogController {
  constructor(private readonly catalogService: ProductCatalogService) {}

  @Get('list')
  @ApiOperation({ summary: 'Get filtered product catalog list' })
  @ApiResponse({
    status: 200,
    description: 'Returns paginated list of products',
  })
  async getProductCatalogList(@Query() query: CatalogListQueryDto) {
    return this.catalogService.getProductCatalogList(query);
  }
}
