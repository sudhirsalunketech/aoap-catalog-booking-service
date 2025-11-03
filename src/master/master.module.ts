import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { CategoryModule } from './category/category.module';
import { PropertyAmenitiesModule } from './property-amenities/property-amenities.module';
import { ProductCodeMasterModule } from './product-code-master/product-code-master.module';
import { PropertyMasterModule } from './property-master/property-master.module';
import { SubCategoryModule } from './sub-category/sub-category.module';
import { ProductBaseRateModule } from './product-base-rate/product-base-rate.module';

@Module({
  imports: [
    ProductCatalogModule,
    S3Module,
    CategoryModule,
    SubCategoryModule,
    PropertyMasterModule,
    PropertyAmenitiesModule,
    ProductCodeMasterModule,
    ProductBaseRateModule,
  ],
  controllers: [],
  providers: [],
  exports: [], // optional, only if used in another module
})
export class MasterModule {}
