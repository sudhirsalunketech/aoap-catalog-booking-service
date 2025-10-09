import { ProductCatalogController } from './product-catalog.controller';
import { ProductCatalogService } from './product-catalog.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ProductCatalogRepo,
  ProductCatalogMaster,
  ProductCatalogUnit,
  ProductCatalogUnitChannelMapping,
  ChannelPartner,
} from '@aoap/aoap-data-layer';
@Module({
  imports: [
    TypeOrmModule.forFeature(
      [
        ProductCatalogRepo,
        ProductCatalogMaster,
        ProductCatalogUnitChannelMapping,
        ChannelPartner,
        ProductCatalogUnit,
      ],
      'postgres',
    ),
  ],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService],
})
export class CatalogModule {}
