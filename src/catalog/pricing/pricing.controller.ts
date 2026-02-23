import { PricingService } from '@/catalog/pricing/pricing.service';
import {
  BulkProductPricingQueryDto,
  GetBulkProductPricingResponseDto,
  GetDetailedBulkProductPricingDto,
  GetDetailedBulkProductPricingResponseDto,
  GetProductPricingDto,
  GetProductPricingResponseDto,
} from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Pricing')
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post('product-pricing')
  @ApiOperation({ summary: 'Get product pricing for date range' })
  @ApiResponse({
    status: 200,
    description: 'Returns pricing for all product-date combinations',
    type: GetProductPricingResponseDto,
  })
  async getProductPricing(
    @Body() dto: GetProductPricingDto,
  ): Promise<GetProductPricingResponseDto> {
    const data = await this.pricingService.getProductPricing(dto);
    return { data };
  }

  @Get('bulk-product-pricing')
  @ApiOperation({
    summary: 'Get bulk product pricing for all products with pricing entries',
    description:
      'Returns paginated pricing data for all products that have pricing entries (override rate, pricing calendar, price matrix, or base rate). Each item in the data array represents a product-date combination with pricing information. Query parameters: startDate, endDate, numberOfGuests (required), page, limit (optional, defaults: page=1, limit=10). Optional filter parameters: productCodes (comma-separated or array), min, max, amenityIds (comma-separated or array). Optional attribute parameters for pricing bifurcation: adult, child, pet (when provided, adult + child must equal numberOfGuests; at least one adult required; pet max 5). In Swagger you can select all attributes and set guest count to match (e.g. numberOfGuests=3, adult=2, child=1, pet=0).',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns paginated pricing data for all products with pricing entries',
    type: GetBulkProductPricingResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid date range',
  })
  async getBulkProductPricing(
    @Query() queryDto: BulkProductPricingQueryDto,
  ): Promise<GetBulkProductPricingResponseDto> {
    return await this.pricingService.getBulkProductPricing(queryDto);
  }

  @Get('detailed-bulk-product-pricing')
  @ApiOperation({
    summary: 'Get detailed bulk product pricing with all min and max prices',
    description:
      'Returns detailed paginated pricing data for all products that have pricing entries. This endpoint includes both minPrice and maxPrice arrays for each date in the range, providing a complete pricing breakdown.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns detailed paginated pricing data with all min and max prices',
    type: GetDetailedBulkProductPricingResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid date range',
  })
  async getDetailedBulkProductPricing(
    @Query() dto: GetDetailedBulkProductPricingDto,
  ): Promise<GetDetailedBulkProductPricingResponseDto> {
    return await this.pricingService.getDetailedBulkProductPricing(dto);
  }
}
