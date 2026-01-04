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
import { PromoCouponsService } from './promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('coupons/promo-coupons')
export class PromoCouponsController {
  private readonly logger = new Logger(PromoCouponsController.name);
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
    this.logger.log(`Create request received: ${JSON.stringify(dto)}`);
    try {
      const data = await this.promoCouponsService.create(dto);
      this.logger.log(
        `Coupon created id=${(data as any)?.couponId || (data as any)?.id}`,
      );
      return { data };
    } catch (err) {
      this.logger.error('Create coupon failed', (err as Error).stack || err);
      throw err;
    }
  }

  @Get()
  @ApiOperation({
    summary: 'List promo coupons (search + status + pagination)',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['ALL', 'ACTIVE', 'SCHEDULED', 'EXPIRED'],
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getAll(
    @Query('search') search?: string,
    @Query('status') status: 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' = 'ALL',
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    this.logger.log(
      `List request: search=${search ?? ''} status=${status} page=${page} limit=${limit}`,
    );
    try {
      const result = await this.promoCouponsService.findAll(
        { search, status },
        Number(page),
        Number(limit),
      );
      this.logger.log(
        `List result: returned=${
          Array.isArray((result as any)?.data) ? (result as any).data.length : 0
        } total=${(result as any)?.total}`,
      );
      return result;
    } catch (err) {
      this.logger.error('List coupons failed', (err as Error).stack || err);
      throw err;
    }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get coupon by id' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 200, description: 'Coupon', type: PromoCoupon })
  async getOne(@Param('id') id: string) {
    this.logger.log(`GetOne request: id=${id}`);
    try {
      const data = await this.promoCouponsService.getById(id);
      this.logger.log(`GetOne result: id=${id} found=${!!data}`);
      return { data };
    } catch (err) {
      this.logger.error(`GetOne failed id=${id}`, (err as Error).stack || err);
      throw err;
    }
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
    this.logger.log(`Update request id=${id} payload=${JSON.stringify(dto)}`);
    try {
      const data = await this.promoCouponsService.update(id, dto);
      this.logger.log(`Update success id=${id}`);
      return { data };
    } catch (err) {
      this.logger.error(`Update failed id=${id}`, (err as Error).stack || err);
      throw err;
    }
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
    this.logger.log(`Delete request id=${id}`);
    try {
      await this.promoCouponsService.remove(id);
      this.logger.log(`Delete success id=${id}`);
      return;
    } catch (err) {
      this.logger.error(`Delete failed id=${id}`, (err as Error).stack || err);
      throw err;
    }
  }
}
