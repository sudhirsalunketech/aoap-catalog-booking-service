import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PostgresConnectionModule } from '@aoap/aoap-data-layer';
import { CatalogModule } from './catalog/product-catalog.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PostgresConnectionModule.forRoot(),
    CatalogModule, // ✅ this handles ProductCatalogRepo + Service + Controller
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
