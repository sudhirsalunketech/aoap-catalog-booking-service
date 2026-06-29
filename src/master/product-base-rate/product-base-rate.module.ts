import { ExportModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { CatalogPricingAdminNotificationModule } from '../catalog-pricing-admin-notification.module';
import { ProductBaseRateController } from './product-base-rate.controller';
import { ProductBaseRateService } from './product-base-rate.service';

@Module({
  imports: [
    ProductCatalogModule,
    ExportModule,
    CatalogPricingAdminNotificationModule,
  ],
  controllers: [ProductBaseRateController],
  providers: [ProductBaseRateService],
})
export class ProductBaseRateModule {}
