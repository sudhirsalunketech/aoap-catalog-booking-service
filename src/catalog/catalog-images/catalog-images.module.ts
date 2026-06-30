import {
  CatalogProductMediaModule,
  ProductCatalogModule,
  S3Module,
  StaffUser,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogImagesController } from './catalog-images.controller';
import { CatalogImagesService } from './catalog-images.service';

@Module({
  imports: [
    CatalogProductMediaModule,
    ProductCatalogModule,
    S3Module,
    TypeOrmModule.forFeature([StaffUser], 'postgres'),
    WinstonLoggingModule.register({ serviceName: 'booking' }),
  ],
  controllers: [CatalogImagesController],
  providers: [CatalogImagesService],
  exports: [CatalogImagesService],
})
export class CatalogImagesModule {}
