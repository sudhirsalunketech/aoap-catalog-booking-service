import { PromoCouponDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoCouponApplicabilityController } from './promo-coupon-applicability.controller';
import { PromoCouponApplicabilityService } from './promo-coupon-applicability.service';

@Module({
  imports: [PromoCouponDataModule],
  controllers: [PromoCouponApplicabilityController],
  providers: [PromoCouponApplicabilityService],
  exports: [PromoCouponApplicabilityService],
})
export class PromoCouponApplicabilityModule {}
