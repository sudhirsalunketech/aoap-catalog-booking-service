import { Module } from '@nestjs/common';
import { BookingsModule } from '@aoap/aoap-data-layer';
import { AdminBookingGuestController } from './admin-booking-guest.controller';
import { AdminBookingGuestService } from './admin-booking-guest.service';

@Module({
  imports: [BookingsModule],
  controllers: [AdminBookingGuestController],
  providers: [AdminBookingGuestService],
  exports: [AdminBookingGuestService],
})
export class AdminBookingGuestModule {}
