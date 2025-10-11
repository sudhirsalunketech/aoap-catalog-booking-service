import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventsModule } from './events/events.module';
import { PostgresConnectionModule } from '@aoap/aoap-data-layer';
import { CatalogModule } from './catalog/catalog.module';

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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
