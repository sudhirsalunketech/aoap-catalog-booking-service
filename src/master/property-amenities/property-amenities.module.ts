import {
  ExportModule,
  ProductCatalogModule,
  S3Module,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PropertyAmenitiesController } from './property-amenities.controller';
import { PropertyAmenitiesService } from './property-amenities.service';

@Module({
  imports: [ProductCatalogModule, S3Module, ExportModule],
  controllers: [PropertyAmenitiesController],
  providers: [PropertyAmenitiesService],
})
export class PropertyAmenitiesModule {}
