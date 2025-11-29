import { Module } from '@nestjs/common';
import { BundleItemsMasterController } from './bundle-items-master.controller';
import { BundleItemsMasterService } from './bundle-items-master.service';
import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule, S3Module],
  controllers: [BundleItemsMasterController],
  providers: [BundleItemsMasterService],
})
export class BundleItemsMasterModule {}
