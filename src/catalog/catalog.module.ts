import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';
import { ProductCatalogController } from './catalog.controller';
import { ProductCatalogService } from './catalog.service';

@Module({
  imports: [ProductCatalogModule],
  controllers: [ProductCatalogController],
  providers: [ProductCatalogService],
  exports: [ProductCatalogService], // optional, only if used in another module
})
export class CatalogModule {}
