import { Module } from '@nestjs/common';
import { PropertyAmenitiesController } from './property-amenities.controller';
import { PropertyAmenitiesService } from './property-amenities.service';
import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule, S3Module],
  controllers: [PropertyAmenitiesController],
  providers: [PropertyAmenitiesService],
})
export class PropertyAmenitiesModule {}
