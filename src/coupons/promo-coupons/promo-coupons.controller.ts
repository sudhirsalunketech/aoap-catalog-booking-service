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
import { PromoCouponsService } from './promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('coupons/promo-coupons')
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

  // Index returning all (no pagination)
  @Get('')
  @ApiOperation({
    summary: 'Get promo coupons (status filter + pagination)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['ALL', 'ACTIVE', 'SCHEDULED', 'EXPIRED'],
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiResponse({
    status: 200,
    description: 'Paginated promo coupons',
  })
  async getAll(
    @Query('status') status: 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' = 'ALL',
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.promoCouponsService.findAll(
      status,
      Number(page),
      Number(limit),
    );
  }

  @Get()
  @ApiOperation({ summary: 'Paginated list of coupons (filters optional)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({
    status: 200,
    description: 'List',
    schema: { example: { data: [], total: 0, page: 1, limit: 10 } },
  })
  async list(@Query() query: ListCouponsDto) {
    return await this.promoCouponsService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get coupon by id' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 200, description: 'Coupon', type: PromoCoupon })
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
    return;
  }
}
