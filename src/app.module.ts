import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PostgresConnectionModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PostgresConnectionModule.forRoot(),
  ],

  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
