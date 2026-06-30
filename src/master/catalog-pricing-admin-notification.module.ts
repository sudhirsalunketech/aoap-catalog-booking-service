import { Module } from '@nestjs/common';
import { CatalogPricingAdminNotificationService } from './catalog-pricing-admin-notification.service';

@Module({
  providers: [CatalogPricingAdminNotificationService],
  exports: [CatalogPricingAdminNotificationService],
})
export class CatalogPricingAdminNotificationModule {}
