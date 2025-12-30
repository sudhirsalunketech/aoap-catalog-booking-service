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
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PromoCouponsService } from './promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('promo-coupons')
export class PromoCouponsController {
  constructor(private readonly promoCouponsService: PromoCouponsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a promo coupon',
    description:
      'Creates a new promo coupon. If `code` is not provided, a unique 8-character alphanumeric code is generated automatically.',
  })
  @ApiBody({ type: CreateCouponDto })
  @ApiResponse({
    status: 201,
    description: 'Coupon created successfully',
    type: PromoCoupon,
  })
  async create(@Body() dto: CreateCouponDto) {
    const data = await this.promoCouponsService.create(dto);
    return { data };
  }

  @Get('all')
  @ApiOperation({
    summary: 'Get all promo coupons',
    description:
      'Returns all promo coupons irrespective of active/inactive status.',
  })
  @ApiResponse({
    status: 200,
    description: 'All promo coupons',
    type: [PromoCoupon],
  })
  async getAll() {
    const data = await this.promoCouponsService.findAll();
    return { data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get promo coupon by ID' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({
    status: 200,
    description: 'Coupon found',
    type: PromoCoupon,
  })
  async getOne(@Param('id') id: string) {
    const data = await this.promoCouponsService.getById(id);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update promo coupon',
    description: 'Partially updates an existing promo coupon',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponDto })
  @ApiResponse({
    status: 200,
    description: 'Coupon updated successfully',
    type: PromoCoupon,
  })
  async update(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    const data = await this.promoCouponsService.update(id, dto);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete promo coupon',
    description: 'Permanently deletes the promo coupon',
  })
  @ApiParam({ name: 'id', example: '2' })
  @ApiResponse({
    status: 204,
    description: 'Coupon deleted successfully',
  })
  async delete(@Param('id') id: string) {
    await this.promoCouponsService.remove(id);
  }
}
