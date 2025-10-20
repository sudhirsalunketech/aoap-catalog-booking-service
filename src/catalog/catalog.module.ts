import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ProductCatalogController } from './catalog.controller';
import { ProductCatalogService } from './catalog.service';

@Module({
  imports: [ProductCatalogModule, S3Module],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService],
  exports: [ProductCatalogService], // optional, only if used in another module
})
export class CatalogModule {}
