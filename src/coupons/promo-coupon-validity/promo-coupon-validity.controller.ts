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
  create(@Body() dto: CreatePromoCouponValidityDto) {
    const data = this.service.create(dto);
    return { data };
  }

  @Get('all')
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
    const data = await this.service.findAll();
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
  findOne(@Param('id') id: string) {
    const data = this.service.findById(id);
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
  update(@Param('id') id: string, @Body() dto: UpdatePromoCouponValidityDto) {
    const data = this.service.update(id, dto);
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
    await this.service.remove(id);
  }
}
