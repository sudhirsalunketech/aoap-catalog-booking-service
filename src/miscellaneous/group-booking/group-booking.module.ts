import { Module } from '@nestjs/common';
import { CommonModule } from '@aoap/aoap-data-layer';
import { GroupBookingController } from './group-booking.controller';
import { GroupBookingService } from './group-booking.service';

@Module({
  imports: [CommonModule],
  controllers: [GroupBookingController],
  providers: [GroupBookingService],
})
export class GroupBookingModule {}
