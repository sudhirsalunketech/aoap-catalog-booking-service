import { ProductCatalogController } from '@/catalog/catalog.controller';
import { ProductCatalogService } from '@/catalog/catalog.service';
import { FiltersModule } from '@/catalog/filters/filters.module';
import { PricingModule } from '@/catalog/pricing/pricing.module';
import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';

@Module({
  imports: [ProductCatalogModule, S3Module, PricingModule, FiltersModule],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService],
  exports: [ProductCatalogService], // optional, only if used in another module
})
export class CatalogModule {}
