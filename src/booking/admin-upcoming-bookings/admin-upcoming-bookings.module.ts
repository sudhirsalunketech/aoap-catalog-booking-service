import { Module } from '@nestjs/common';
import { AdminUpcomingBookingsService } from './admin-upcoming-bookings.service';
import { AdminUpcomingBookingsController } from './admin-upcoming-bookings.controller';
import { BookingsModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [BookingsModule],
  providers: [AdminUpcomingBookingsService],
  controllers: [AdminUpcomingBookingsController],
  exports: [AdminUpcomingBookingsService],
})
export class AdminUpcomingBookingsModule {}
