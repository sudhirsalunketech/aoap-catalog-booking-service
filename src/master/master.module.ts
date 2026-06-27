import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { CategoryModule } from './category/category.module';
import { PropertyAmenitiesModule } from './property-amenities/property-amenities.module';
import { ProductCodeMasterModule } from './product-code-master/product-code-master.module';
import { PropertyMasterModule } from './property-master/property-master.module';
import { SubCategoryModule } from './sub-category/sub-category.module';
import { ProductBaseRateModule } from './product-base-rate/product-base-rate.module';
import { ProductPriceMatrixModule } from './product-price-matrix/product-price-matrix.module';
import { BundleItemsMasterModule } from './bundle-items-master/bundle-items-master.module';
import { ProductBundleMapModule } from './product-bundle-map/product-bundle-map.module';
import { DropdownListModule } from './dropdown-list/dropdown-list.module';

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
    ProductPriceMatrixModule,
    BundleItemsMasterModule,
    ProductBundleMapModule,
    DropdownListModule,
  ],
  controllers: [],
  providers: [],
  exports: [], // optional, only if used in another module
})
export class MasterModule {}
