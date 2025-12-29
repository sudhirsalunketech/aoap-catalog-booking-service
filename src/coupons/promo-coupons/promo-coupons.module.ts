import { PromoCouponDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoCouponsController } from './promo-coupons.controller';
import { PromoCouponsService } from './promo-coupons.service';

@Module({
  imports: [PromoCouponDataModule],
  controllers: [PromoCouponsController],
  providers: [PromoCouponsService],
  exports: [PromoCouponsService],
})
export class PromoCouponsModule {}
