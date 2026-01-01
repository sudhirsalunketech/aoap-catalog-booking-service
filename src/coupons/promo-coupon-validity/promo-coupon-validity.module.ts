import { PromoCouponDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoCouponValidityController } from './promo-coupon-validity.controller';
import { PromoCouponValidityService } from './promo-coupon-validity.service';

@Module({
  imports: [PromoCouponDataModule],
  controllers: [PromoCouponValidityController],
  providers: [PromoCouponValidityService],
})
export class PromoCouponValidityModule {}
