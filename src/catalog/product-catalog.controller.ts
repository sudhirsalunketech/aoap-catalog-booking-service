import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { ProductCatalogService } from './product-catalog.service';
import { ProductCatalogMaster } from '@aoap/aoap-data-layer';

@ApiTags('Product Catalog')
@Controller('api/catalog')
export class ProductCatalogController {
  constructor(private readonly catalogService: ProductCatalogService) {}

  @Get('list')
  @ApiOperation({
    summary: 'Get filtered product catalog list',
    description:
      'Returns a list of products filtered by optional search keyword (e.g., lodging, rv, etc.).',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'lodging',
    description:
      'Optional search keyword to filter products by name or description',
  })
  @ApiResponse({
    status: 200,
    description: 'List of filtered products',
    type: [ProductCatalogMaster],
  })
  async getFilteredProducts(
    @Query('search') search?: string,
  ): Promise<ProductCatalogMaster[]> {
    return this.catalogService.getProductsByType(search);
  }
}
