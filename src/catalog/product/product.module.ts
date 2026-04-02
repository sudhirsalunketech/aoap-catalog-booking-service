import { ExportModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';

@Module({
  imports: [ProductCatalogModule, ExportModule],
  providers: [ProductService],
  controllers: [ProductController],
  exports: [ProductService],
})
export class ProductModule {}
