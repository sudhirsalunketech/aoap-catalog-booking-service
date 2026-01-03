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
  CreatePromoRuleDto,
  ListPromoCouponRulesDto,
  PromoCouponRule,
  UpdatePromoCouponRuleDto,
} from '@aoap/aoap-data-layer';

import { PromoCouponRulesService } from './promo-coupon-rules.service';

@ApiTags('Promo Coupon Rules')
@Controller('coupons/promo-coupon-rules')
export class PromoCouponRulesController {
  constructor(private readonly rulesService: PromoCouponRulesService) {}

  @Post()
  @ApiOperation({ summary: 'Create coupon rule' })
  @ApiBody({ type: CreatePromoRuleDto })
  @ApiResponse({ status: 201, type: PromoCouponRule })
  async create(@Body() dto: CreatePromoRuleDto) {
    return { data: await this.rulesService.create(dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List coupon rules' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'couponId', required: false })
  async list(@Query() query: ListPromoCouponRulesDto) {
    return this.rulesService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get rule by id' })
  @ApiParam({ name: 'id' })
  async getOne(@Param('id') id: string) {
    return { data: await this.rulesService.getById(id) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update rule' })
  @ApiBody({ type: UpdatePromoCouponRuleDto })
  async update(@Param('id') id: string, @Body() dto: UpdatePromoCouponRuleDto) {
    return { data: await this.rulesService.update(id, dto) };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft delete rule' })
  async remove(@Param('id') id: string) {
    await this.rulesService.remove(id);
  }
}
