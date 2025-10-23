import { Module } from '@nestjs/common';
import { PropertyMasterController } from './property-master.controller';
import { PropertyMasterService } from './property-master.service';
import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule, S3Module],
  controllers: [PropertyMasterController],
  providers: [PropertyMasterService],
})
export class PropertyMasterModule {}
