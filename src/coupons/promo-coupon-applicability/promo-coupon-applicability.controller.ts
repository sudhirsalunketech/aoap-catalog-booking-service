import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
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
  private readonly logger = new Logger(PromoCouponApplicabilityController.name);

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
    this.logger.log(
      `Create applicability request received | couponId=${dto.couponId} scope=${dto.scope}`,
    );

    const data = await this.applicabilityService.create(dto);

    this.logger.log(
      `Applicability created successfully | applicabilityId=${data.id}`,
    );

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
    this.logger.log(
      `List applicabilities | couponId=${query.couponId} scope=${query.scope} page=${query.page} limit=${query.limit}`,
    );

    const result = await this.applicabilityService.list(query);

    this.logger.log(
      `Applicabilities fetched | count=${result.data.length} total=${result.total}`,
    );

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
    this.logger.log(`Get applicability by id | id=${id}`);

    const data = await this.applicabilityService.getById(id);

    this.logger.log(`Applicability fetched | id=${id}`);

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
    this.logger.log(`Update applicability request | id=${id}`);

    const data = await this.applicabilityService.update(id, dto);

    this.logger.log(`Applicability updated successfully | id=${id}`);

    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft delete applicability (is_active=false)' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  async remove(@Param('id') id: string) {
    this.logger.warn(`Soft delete applicability | id=${id}`);

    await this.applicabilityService.softDelete(id);

    this.logger.log(`Applicability soft deleted | id=${id}`);
    return;
  }
}
