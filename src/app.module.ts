import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { BookingModule } from '@/booking/booking.module';
import {
  AwsModule,
  PostgresConnectionModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CartModule } from './cart/cart.module';
import { CatalogModule } from './catalog/catalog.module';
import { CatalogPolicyModule } from './catalog/policy/product-policy.module';
import { EventsModule } from './events/events.module';
import { MasterModule } from './master/master.module';
import { CommonModule } from './common/common.module';

@Module({
  imports: [
    PostgresConnectionModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PostgresConnectionModule.forRoot(),
    CatalogModule, // ✅ this handles ProductCatalogRepo + Service + Controller
    EventsModule,
    BookingModule,
    MasterModule,
    CatalogPolicyModule,
    CartModule, // ✅ Cart service with all APIs
    AwsModule.forRoot(),
    WinstonLoggingModule.register({ serviceName: 'booking' }),
    CommonModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
