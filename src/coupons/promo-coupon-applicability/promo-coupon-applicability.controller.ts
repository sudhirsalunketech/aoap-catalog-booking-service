import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import {
  CreatePromoApplicabilityDto,
  ListPromoCouponApplicabilityDto,
  PromoCouponApplicability,
  UpdatePromoCouponApplicabilityDto,
} from '@aoap/aoap-data-layer';

import { PromoCouponApplicabilityService } from './promo-coupon-applicability.service';

@ApiTags('Promo Coupon Applicability')
@Controller('coupons/promo-coupon-applicability')
export class PromoCouponApplicabilityController {
  constructor(
    private readonly applicabilityService: PromoCouponApplicabilityService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create coupon applicability (e.g., PRODUCT)' })
  @ApiBody({ type: CreatePromoApplicabilityDto })
  @ApiResponse({
    status: 201,
    description: 'Applicability created',
    type: PromoCouponApplicability,
  })
  async create(@Body() dto: CreatePromoApplicabilityDto) {
    const data = await this.applicabilityService.create(dto);
    return { data };
  }

  @Get()
  @ApiOperation({
    summary: 'List coupon applicabilities (paginated + filters)',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'couponId', required: false })
  @ApiQuery({ name: 'scope', required: false, example: 'PRODUCT' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiResponse({ status: 200, description: 'List of applicabilities' })
  async list(@Query() query: ListPromoCouponApplicabilityDto) {
    // Service returns { data, total, page, limit }
    const result = await this.applicabilityService.list(query);
    return result;
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get applicability by id' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({
    status: 200,
    description: 'Applicability',
    type: PromoCouponApplicability,
  })
  async getOne(@Param('id') id: string) {
    const data = await this.applicabilityService.getById(id);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update applicability (partial)' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdatePromoCouponApplicabilityDto })
  @ApiResponse({
    status: 200,
    description: 'Updated applicability',
    type: PromoCouponApplicability,
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePromoCouponApplicabilityDto,
  ) {
    const data = await this.applicabilityService.update(id, dto);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft delete applicability (is_active=false)' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  async remove(@Param('id') id: string) {
    await this.applicabilityService.softDelete(id);
    return;
  }
}
