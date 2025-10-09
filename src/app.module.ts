import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  PostgresConnectionModule,
  ProductCatalogRepo,
} from '@aoap/aoap-data-layer';
import { ProductCatalogController } from './catalog/product-catalog.controller';
import { ProductCatalogService } from './catalog/product-catalog.service';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PostgresConnectionModule.forRoot(),
  ],

  controllers: [AppController, ProductCatalogController],
  providers: [AppService, ProductCatalogService, ProductCatalogRepo],
})
export class AppModule {}
