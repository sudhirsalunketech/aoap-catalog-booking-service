import { GetFiltersResponseDto } from '@aoap/aoap-data-layer';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FiltersService } from './filters.service';

@ApiTags('Filters')
@Controller('catalog-filters-list')
export class FiltersController {
  constructor(private readonly filtersService: FiltersService) {}

  @Get()
  @ApiOperation({
    summary: 'Get available filter options',
    description:
      'Returns all available filter options including types of stay (product codes), price range, and amenities. Use these options to filter products in the bulk-product-pricing API.',
  })
  @ApiResponse({
    status: 200,
    description: 'Filter options retrieved successfully',
    type: GetFiltersResponseDto,
  })
  async getFilters(): Promise<GetFiltersResponseDto> {
    return await this.filtersService.getFilters();
  }
}
