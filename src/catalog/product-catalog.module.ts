import { ProductCatalogController } from './product-catalog.controller';
import { ProductCatalogService } from './product-catalog.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ProductCatalogRepo,
  ProductCatalogMaster,
  Category,
  SubCategory,
  ProductCatalogMedia,
  ProductCatalogBaseRate,
  ProductCatalogRateOverride,
  ProductCatalogPolicy,
  ProductCatalogAmenity,
  ProductCatalogUnit,
  ChannelPartner,
  ProductCatalogUnitChannelMapping,
  PropertyAmenities,
  PropertyMaster,
  ProductCatalogModule,
} from '@aoap/aoap-data-layer';
@Module({
  imports: [
    TypeOrmModule.forFeature(
      [
        ProductCatalogMaster,
        Category,
        SubCategory,
        ProductCatalogMedia,
        ProductCatalogBaseRate,
        ProductCatalogRateOverride,
        ProductCatalogPolicy,
        ProductCatalogAmenity,
        ProductCatalogUnit,
        ChannelPartner,
        ProductCatalogUnitChannelMapping,
        PropertyAmenities,
        PropertyMaster,
        ProductCatalogModule,
      ],
      'postgres',
    ),
  ],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService, ProductCatalogRepo],
})
export class CatalogModule {}
