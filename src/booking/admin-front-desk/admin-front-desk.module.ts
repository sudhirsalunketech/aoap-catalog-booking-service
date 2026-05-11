import { Module } from '@nestjs/common';
import { AdminFrontDeskService } from './admin-front-desk.service';
import { AdminFrontDeskController } from './admin-front-desk.controller';
import { BookingsModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [BookingsModule],
  providers: [AdminFrontDeskService],
  controllers: [AdminFrontDeskController],
})
export class AdminFrontDeskModule {}
