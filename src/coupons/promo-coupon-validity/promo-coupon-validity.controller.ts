import {
  CreatePromoCouponValidityDto,
  PromoCouponValidity,
  UpdatePromoCouponValidityDto,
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
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PromoCouponValidityService } from './promo-coupon-validity.service';

@ApiTags('Promo Coupon Validity')
@Controller('coupons/promo-coupon-validity')
export class PromoCouponValidityController {
  private readonly logger = new Logger(PromoCouponValidityController.name);
  constructor(private readonly service: PromoCouponValidityService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Create promo coupon validity',
    description:
      'Creates a validity rule for a promo coupon using date ranges, days of week, or specific dates.',
  })
  @ApiBody({ type: CreatePromoCouponValidityDto })
  @ApiResponse({
    status: 201,
    description: 'Coupon validity created successfully',
    type: PromoCouponValidity,
  })
  async create(@Body() dto: CreatePromoCouponValidityDto) {
    this.logger.log(`Create validity request | couponId=${dto.couponId}`);
    const data = await this.service.create(dto);
    this.logger.log(
      `Coupon validity created successfully | validityId=${data.id}`,
    );
    return { data };
  }

  @Get('')
  @ApiOperation({
    summary: 'Get all promo coupon validities',
    description:
      'Returns all promo coupon validity records (active and inactive).',
  })
  @ApiResponse({
    status: 200,
    description: 'List of promo coupon validities',
    type: [PromoCouponValidity],
  })
  async findAll() {
    this.logger.log('Fetch all promo coupon validities');
    const data = await this.service.findAll();
    this.logger.log(`Promo coupon validities fetched | count=${data.length}`);
    return { data };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get promo coupon validity by ID',
  })
  @ApiParam({
    name: 'id',
    description: 'Promo coupon validity ID',
    example: '1',
  })
  @ApiResponse({
    status: 200,
    description: 'Promo coupon validity found',
    type: PromoCouponValidity,
  })
  async findOne(@Param('id') id: string) {
    this.logger.log(`Get promo coupon validity by id | id=${id}`);
    const data = await this.service.findById(id);
    this.logger.log(`Promo coupon validity fetched | id=${id}`);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update promo coupon validity',
    description: 'Partially updates an existing promo coupon validity rule.',
  })
  @ApiParam({
    name: 'id',
    description: 'Promo coupon validity ID',
    example: '1',
  })
  @ApiBody({ type: UpdatePromoCouponValidityDto })
  @ApiResponse({
    status: 200,
    description: 'Promo coupon validity updated successfully',
    type: PromoCouponValidity,
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePromoCouponValidityDto,
  ) {
    this.logger.log(`Update promo coupon validity request | id=${id}`);
    const data = await this.service.update(id, dto);
    this.logger.log(`Promo coupon validity updated successfully | id=${id}`);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Soft delete promo coupon validity',
    description: 'Marks the promo coupon validity as inactive (soft delete).',
  })
  @ApiParam({
    name: 'id',
    description: 'Promo coupon validity ID',
    example: '1',
  })
  @ApiResponse({
    status: 204,
    description: 'Promo coupon validity deleted successfully',
  })
  async remove(@Param('id') id: string) {
    this.logger.warn(`Soft delete promo coupon validity | id=${id}`);
    await this.service.remove(id);
    this.logger.log(`Promo coupon validity soft deleted | id=${id}`);
  }
}
