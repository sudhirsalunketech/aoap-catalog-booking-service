import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductCatalogMaster } from '@aoap/aoap-data-layer';
import { ProductCatalogController } from './product-catalog.controller';
import { ProductCatalogService } from './product-catalog.service';
import { ProductCatalogRepo } from '@aoap/aoap-data-layer';

@Module({
  imports: [TypeOrmModule.forFeature([ProductCatalogMaster], 'postgres')],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService, ProductCatalogRepo],
  exports: [ProductCatalogService], // optional, only if used in another module
})
export class CatalogModule {}
