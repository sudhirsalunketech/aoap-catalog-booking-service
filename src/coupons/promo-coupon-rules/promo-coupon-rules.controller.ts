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
  CreatePromoRuleDto,
  ListPromoCouponRulesDto,
  PromoCouponRule,
  UpdatePromoCouponRuleDto,
} from '@aoap/aoap-data-layer';

import { PromoCouponRulesService } from './promo-coupon-rules.service';

@ApiTags('Promo Coupon Rules')
@Controller('coupons/promo-coupon-rules')
export class PromoCouponRulesController {
  private readonly logger = new Logger(PromoCouponRulesController.name);
  constructor(private readonly rulesService: PromoCouponRulesService) {}

  @Post()
  @ApiOperation({ summary: 'Create coupon rule' })
  @ApiBody({ type: CreatePromoRuleDto })
  @ApiResponse({ status: 201, type: PromoCouponRule })
  async create(@Body() dto: CreatePromoRuleDto) {
    this.logger.log(
      `Create rule request | couponId=${dto.couponId} usageLimit=${dto.usageLimit} perUserLimit=${dto.perUserLimit}}`,
    );
    const data = await this.rulesService.create(dto);
    this.logger.log(`Rule created successfully | ruleId=${data.ruleId}`);
    return { data };
  }

  @Get()
  @ApiOperation({ summary: 'List coupon rules' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'couponId', required: false })
  async list(@Query() query: ListPromoCouponRulesDto) {
    this.logger.log(
      `List rules | couponId=${query.couponId} page=${query.page} limit=${query.limit}`,
    );
    const result = await this.rulesService.list(query);
    this.logger.log(
      `Rules fetched | count=${result.data?.length ?? 0} total=${result.total}`,
    );
    return result;
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get rule by id' })
  @ApiParam({ name: 'id' })
  async getOne(@Param('id') id: string) {
    this.logger.log(`Get rule by id | id=${id}`);
    const data = await this.rulesService.getById(id);
    this.logger.log(`Rule fetched | id=${id}`);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update rule' })
  @ApiBody({ type: UpdatePromoCouponRuleDto })
  async update(@Param('id') id: string, @Body() dto: UpdatePromoCouponRuleDto) {
    this.logger.log(`Update rule request | id=${id}`);
    const data = await this.rulesService.update(id, dto);
    this.logger.log(`Rule updated successfully | id=${id}`);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft delete rule' })
  async remove(@Param('id') id: string) {
    this.logger.warn(`Soft delete rule | id=${id}`);
    await this.rulesService.remove(id);
    this.logger.log(`Rule soft deleted | id=${id}`);
  }
}
