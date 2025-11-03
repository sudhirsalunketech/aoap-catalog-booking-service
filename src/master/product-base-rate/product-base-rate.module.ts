import { Module } from '@nestjs/common';
import { ProductBaseRateController } from './product-base-rate.controller';
import { ProductBaseRateService } from './product-base-rate.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  controllers: [ProductBaseRateController],
  providers: [ProductBaseRateService],
})
export class ProductBaseRateModule {}
