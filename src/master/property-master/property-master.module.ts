import {
  ExportModule,
  ProductCatalogModule,
  S3Module,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PropertyMasterController } from './property-master.controller';
import { PropertyMasterService } from './property-master.service';

@Module({
  imports: [ProductCatalogModule, S3Module, ExportModule],
  controllers: [PropertyMasterController],
  providers: [PropertyMasterService],
})
export class PropertyMasterModule {}
