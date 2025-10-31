import { Module } from '@nestjs/common';
import { ProductCodeMasterController } from './product-code-master.controller';
import { ProductCodeMasterService } from './product-code-master.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  controllers: [ProductCodeMasterController],
  providers: [ProductCodeMasterService],
})
export class ProductCodeMasterModule {}
