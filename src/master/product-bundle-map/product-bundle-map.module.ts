import { Module } from '@nestjs/common';
import { ProductBundleMapController } from './product-bundle-map.controller';
import { ProductBundleMapService } from './product-bundle-map.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  controllers: [ProductBundleMapController],
  providers: [ProductBundleMapService],
})
export class ProductBundleMapModule {}
