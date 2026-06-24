import { PricingService } from '@/catalog/pricing/pricing.service';
import {
  BULK_PRODUCT_PRICING_RESPONSE,
  BULK_PRODUCT_PRICING_RESPONSE_IS_ADDON_FALSE,
  BulkProductPricingQueryDto,
  DETAILED_BULK_PRODUCT_PRICING_RESPONSE,
  DETAILED_BULK_PRODUCT_PRICING_RESPONSE_IS_ADDON_FALSE,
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
      'Returns paginated pricing data for all products that have pricing entries (override rate, pricing calendar, price matrix, or base rate). Products with an empty catalogProduct.images array are omitted. Each item in the data array represents a stay/accommodation product with pricing. The response includes a single top-level `isAddon` flag (not on each product): `true` when at least one active ADD_ON or EXTERNAL_ACTIVITIES sub-category product has pricing — use it to show or hide the add-ons step/button in booking UI. Query parameters: startDate, endDate, numberOfGuests (required), page, limit (optional, defaults: page=1, limit=10). Optional filter parameters: productCodes (comma-separated or array), min, max, amenityIds (comma-separated or array). Without guest breakdown, numberOfGuests cannot exceed BUSINESS.BOOKING.MAX_GUESTS + BUSINESS.BOOKING.MAX_CHILDREN + BUSINESS.BOOKING.MAX_PETS. Optional attribute parameters for pricing bifurcation: adult, child, pet (when provided, adult + child cannot exceed numberOfGuests; numberOfGuests cannot exceed BUSINESS.BOOKING.MAX_GUESTS + child + pet; at least one adult required; adult/child/pet are checked against configured max limits). In Swagger you can select all attributes and set guest count accordingly (e.g. numberOfGuests=3, adult=2, child=1, pet=0).',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns paginated pricing data. Top-level `isAddon` is sent once per response (true when ADD_ON or EXTERNAL_ACTIVITIES products with pricing exist).',
    type: GetBulkProductPricingResponseDto,
    schema: {
      examples: {
        'isAddon true': {
          summary: 'Show add-ons button in booking flow',
          value: BULK_PRODUCT_PRICING_RESPONSE,
        },
        'isAddon false': {
          summary: 'Hide add-ons button in booking flow',
          value: BULK_PRODUCT_PRICING_RESPONSE_IS_ADDON_FALSE,
        },
      },
    },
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
      'Returns detailed paginated pricing data for all products that have pricing entries. This endpoint includes both minPrice and maxPrice arrays for each date in the range, providing a complete pricing breakdown. The response includes a single top-level `isAddon` flag: `true` when at least one active ADD_ON or EXTERNAL_ACTIVITIES sub-category product has pricing — use it to show or hide the add-ons step/button in booking UI.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns detailed paginated pricing data. Top-level `isAddon` is sent once per response (true when ADD_ON or EXTERNAL_ACTIVITIES products with pricing exist).',
    type: GetDetailedBulkProductPricingResponseDto,
    schema: {
      examples: {
        'isAddon true': {
          summary: 'Show add-ons button in booking flow',
          value: DETAILED_BULK_PRODUCT_PRICING_RESPONSE,
        },
        'isAddon false': {
          summary: 'Hide add-ons button in booking flow',
          value: DETAILED_BULK_PRODUCT_PRICING_RESPONSE_IS_ADDON_FALSE,
        },
      },
    },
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
