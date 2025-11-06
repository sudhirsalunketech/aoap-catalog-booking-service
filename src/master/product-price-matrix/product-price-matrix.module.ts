import { Module } from '@nestjs/common';
import { ProductPriceMatrixController } from './product-price-matrix.controller';
import { ProductPriceMatrixService } from './product-price-matrix.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  controllers: [ProductPriceMatrixController],
  providers: [ProductPriceMatrixService],
})
export class ProductPriceMatrixModule {}
