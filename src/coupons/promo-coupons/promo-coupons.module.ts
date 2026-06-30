import {
  ExportModule,
  ProductCatalogModule,
  PromoCouponDataModule,
  StaffUser,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PromoCouponsAdminNotificationService } from './promo-coupons-admin-notification.service';
import { PromoCouponsController } from './promo-coupons.controller';
import { PromoCouponsService } from './promo-coupons.service';

@Module({
  imports: [
    PromoCouponDataModule,
    ProductCatalogModule,
    ExportModule,
    WinstonLoggingModule,
    TypeOrmModule.forFeature([StaffUser], 'postgres'),
  ],
  controllers: [PromoCouponsController],
  providers: [PromoCouponsService, PromoCouponsAdminNotificationService],
  exports: [PromoCouponsService],
})
export class PromoCouponsModule {}
