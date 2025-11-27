import { PricingService } from '@/catalog/pricing/pricing.service';
import {
  BulkProductPricingItemDto,
  GetBulkProductPricingDto,
  GetBulkProductPricingResponseDto,
  GetDetailedBulkProductPricingDto,
  GetDetailedBulkProductPricingResponseDto,
  GetProductPricingDto,
  GetProductPricingResponseDto,
} from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Pricing')
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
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
      'Returns paginated pricing data for all products that have pricing entries (override rate, pricing calendar, price matrix, or base rate). Each item in the data array represents a product-date combination with pricing information.',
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
    @Query() dto: GetBulkProductPricingDto,
  ): Promise<GetBulkProductPricingResponseDto> {
    return await this.pricingService.getBulkProductPricing(dto);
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
