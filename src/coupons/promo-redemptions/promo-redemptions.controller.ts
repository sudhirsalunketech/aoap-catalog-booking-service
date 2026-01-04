import { CreateRedemptionDto } from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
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
      `Redeem coupon request | couponCode=${dto.couponCode} bookingId=${dto.bookingId} productId=${dto.productId} guestId=${dto.guestId ?? 'NA'}`,
    );
    const data = await this.service.create(dto);
    this.logger.log(
      `Coupon redeemed successfully | redemptionId=${data.id} couponCode=${dto.couponCode}`,
    );
    return { data };
  }

  @Get()
  @ApiOperation({ summary: 'List redemptions (paginated)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'List' })
  async list(@Query() query: any) {
    this.logger.log(
      `List redemptions | couponId=${query.couponId} userId=${query.userId} page=${query.page} limit=${query.limit}`,
    );
    const result = await this.service.list(query);
    this.logger.log(
      `Redemptions fetched | count=${result.data?.length ?? 0} total=${result.total}`,
    );
    return result;
  }
}
