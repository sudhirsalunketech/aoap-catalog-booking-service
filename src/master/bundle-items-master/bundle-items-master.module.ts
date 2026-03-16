import {
  ExportModule,
  ProductCatalogModule,
  S3Module,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { BundleItemsMasterController } from './bundle-items-master.controller';
import { BundleItemsMasterService } from './bundle-items-master.service';

@Module({
  imports: [ProductCatalogModule, S3Module, ExportModule],
  controllers: [BundleItemsMasterController],
  providers: [BundleItemsMasterService],
})
export class BundleItemsMasterModule {}
