import { CreateRedemptionDto } from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PromoRedemptionsService } from './promo-redemptions.service';

@ApiTags('Promo Redemptions')
@Controller('coupons/promo-redemptions')
export class PromoRedemptionsController {
  constructor(private readonly service: PromoRedemptionsService) {}

  @Post()
  @ApiOperation({ summary: 'Redeem a coupon' })
  @ApiBody({ type: CreateRedemptionDto })
  @ApiResponse({ status: 201, description: 'Redemption successful' })
  async create(@Body() dto: CreateRedemptionDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  @ApiOperation({ summary: 'List redemptions (paginated)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'List' })
  async list(@Query() query: any) {
    return await this.service.list(query);
  }
}
