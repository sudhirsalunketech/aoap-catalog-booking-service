import { PricingService } from '@/catalog/pricing/pricing.service';
import {
  GetBulkProductPricingDto,
  GetBulkProductPricingResponseDto,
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
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns paginated pricing data for all products with pricing entries',
    type: GetBulkProductPricingResponseDto,
  })
  async getBulkProductPricing(
    @Query() dto: GetBulkProductPricingDto,
  ): Promise<GetBulkProductPricingResponseDto> {
    return await this.pricingService.getBulkProductPricing(dto);
  }
}
