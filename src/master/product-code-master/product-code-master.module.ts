import { ExportModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ProductCodeMasterController } from './product-code-master.controller';
import { ProductCodeMasterService } from './product-code-master.service';

@Module({
  imports: [ProductCatalogModule, ExportModule],
  controllers: [ProductCodeMasterController],
  providers: [ProductCodeMasterService],
})
export class ProductCodeMasterModule {}
