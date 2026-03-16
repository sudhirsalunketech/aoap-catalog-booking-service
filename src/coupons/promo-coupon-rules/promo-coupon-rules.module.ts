import { PromoCouponDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoCouponRulesController } from './promo-coupon-rules.controller';
import { PromoCouponRulesService } from './promo-coupon-rules.service';

@Module({
  imports: [PromoCouponDataModule],
  controllers: [PromoCouponRulesController],
  providers: [PromoCouponRulesService],
})
export class PromoCouponRulesModule {}
