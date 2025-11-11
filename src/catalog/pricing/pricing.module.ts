import { PricingController } from '@/catalog/pricing/pricing.controller';
import { PricingService } from '@/catalog/pricing/pricing.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';

@Module({
  imports: [ProductCatalogModule],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
