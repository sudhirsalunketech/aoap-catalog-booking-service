import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { AwsModule, PostgresConnectionModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogModule } from './catalog/catalog.module';
import { CatalogBaseRateModule } from './catalog/product-catalog-base-rate.module';
import { EventsModule } from './events/events.module';
import { MasterModule } from './master/master.module';
import { JwtStrategy } from './strategies/jwt.strategy';
@Module({
  imports: [
    PostgresConnectionModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PostgresConnectionModule.forRoot(),
    CatalogModule, // ✅ this handles ProductCatalogRepo + Service + Controller
    CatalogBaseRateModule,
    EventsModule,
    MasterModule,
    AwsModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [AppService, JwtStrategy],
})
export class AppModule {}
