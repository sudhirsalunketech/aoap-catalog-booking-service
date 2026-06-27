import {
  PromoCouponDataModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoCouponsAdminNotificationService } from './promo-coupons-admin-notification.service';
import { PromoCouponsController } from './promo-coupons.controller';
import { PromoCouponsService } from './promo-coupons.service';

@Module({
  imports: [PromoCouponDataModule, WinstonLoggingModule],
  controllers: [PromoCouponsController],
  providers: [PromoCouponsService, PromoCouponsAdminNotificationService],
  exports: [PromoCouponsService],
})
export class PromoCouponsModule {}
