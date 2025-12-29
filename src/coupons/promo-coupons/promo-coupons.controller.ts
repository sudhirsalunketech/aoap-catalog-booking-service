import {
  CreateCouponDto,
  ListCouponsDto,
  PromoCoupon,
  UpdateCouponDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PromoCouponsService } from '../promo-coupons/promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('promo-coupons')
export class PromoCouponsController {
  constructor(private readonly promoCouponsService: PromoCouponsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a promo coupon (code generated if omitted)',
  })
  @ApiResponse({
    status: 201,
    description: 'Coupon created',
    type: PromoCoupon,
  })
  async create(@Body() dto: CreateCouponDto) {
    const data = await this.promoCouponsService.create(dto);
    return { data };
  }

  @Get()
  @ApiOperation({ summary: 'List promo coupons (pagination + filters)' })
  @ApiResponse({ status: 200, description: 'List of coupons' })
  async list(@Query() query: ListCouponsDto) {
    // return shape consistent with other controllers (pricing example)
    const result = await this.promoCouponsService.list(query);
    return result; // list service returns { data, total, page, limit }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get promo coupon by id' })
  @ApiResponse({ status: 200, description: 'Coupon', type: PromoCoupon })
  async getOne(@Param('id', ParseIntPipe) id: number) {
    const data = await this.promoCouponsService.getById(id);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update promo coupon (partial)' })
  @ApiResponse({
    status: 200,
    description: 'Updated coupon',
    type: PromoCoupon,
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCouponDto,
  ) {
    const data = await this.promoCouponsService.update(id, dto);
    return { data };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete promo coupon (sets is_active=false)' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.promoCouponsService.remove(id);
    return { data: null };
  }
}
