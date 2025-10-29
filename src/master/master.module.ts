import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { MasterController } from './master.controller';
import { MasterService } from './master.service';
import { CategoryModule } from './category/category.module';
import { SubCategoryModule } from './sub-category/sub-category.module';
import { PropertyMasterModule } from './property-master/property-master.module';
import { PropertyAmenitiesModule } from './property-amenities/property-amenities.module';
import { ProductCodeMasterModule } from './product-code-master/product-code-master.module';

@Module({
  imports: [
    ProductCatalogModule,
    S3Module,
    CategoryModule,
    SubCategoryModule,
    PropertyMasterModule,
    PropertyAmenitiesModule,
    ProductCodeMasterModule,
  ],
  controllers: [MasterController],
  providers: [MasterService],
  exports: [MasterService], // optional, only if used in another module
})
export class MasterModule {}
