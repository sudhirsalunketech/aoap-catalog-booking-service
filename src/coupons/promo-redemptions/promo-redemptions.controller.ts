import {
  CreateRedemptionDto,
  ReverseRedemptionDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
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
import { PromoRedemptionsService } from './promo-redemptions.service';

@ApiTags('Promo Redemptions')
@Controller('coupons/promo-redemptions')
export class PromoRedemptionsController {
  private readonly logger = new Logger(PromoRedemptionsController.name);
  constructor(private readonly service: PromoRedemptionsService) {}

  @Post()
  @ApiOperation({ summary: 'Redeem a coupon' })
  @ApiBody({ type: CreateRedemptionDto })
  @ApiResponse({ status: 201, description: 'Redemption successful' })
  async create(@Body() dto: CreateRedemptionDto) {
    this.logger.log(
      `Redeem coupon request | couponId=${dto.couponId} bookingId=${dto.bookingId}`,
    );
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  @ApiOperation({ summary: 'List redemptions (paginated)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'couponId', required: false })
  @ApiQuery({ name: 'bookingId', required: false })
  @ApiQuery({ name: 'guestId', required: false })
  @ApiQuery({ name: 'status', required: false })
  async list(@Query() query: any) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get redemption by id' })
  @ApiParam({ name: 'id' })
  async getOne(@Param('id') id: string) {
    const data = await this.service.getById(id);
    if (!data) {
      throw new NotFoundException('Redemption not found');
    }
    return { data };
  }

  @Post(':id/reverse')
  @ApiOperation({ summary: 'Reverse a redemption (rollback usage pool)' })
  @ApiParam({ name: 'id' })
  @ApiBody({ type: ReverseRedemptionDto })
  async reverse(@Param('id') id: string, @Body() dto: ReverseRedemptionDto) {
    const data = await this.service.reverse(id, dto);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Soft delete redemption record' })
  @ApiParam({ name: 'id' })
  async update(@Param('id') id: string) {
    const data = await this.service.remove(id);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft delete redemption record' })
  @ApiParam({ name: 'id' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }
}
