import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventsModule } from './events/events.module';
import { AwsModule, PostgresConnectionModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [
    PostgresConnectionModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    EventsModule,
    AwsModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
