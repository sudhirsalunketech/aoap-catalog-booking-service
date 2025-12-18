import { ExportModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ProductPriceMatrixController } from './product-price-matrix.controller';
import { ProductPriceMatrixService } from './product-price-matrix.service';

@Module({
  imports: [ProductCatalogModule, ExportModule],
  controllers: [ProductPriceMatrixController],
  providers: [ProductPriceMatrixService],
})
export class ProductPriceMatrixModule {}
