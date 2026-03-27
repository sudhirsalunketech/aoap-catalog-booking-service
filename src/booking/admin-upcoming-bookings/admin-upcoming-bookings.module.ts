import { BookingsModule, ExportModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { AdminUpcomingBookingsController } from './admin-upcoming-bookings.controller';
import { AdminUpcomingBookingsService } from './admin-upcoming-bookings.service';

@Module({
  imports: [BookingsModule, ExportModule],
  providers: [AdminUpcomingBookingsService],
  controllers: [AdminUpcomingBookingsController],
  exports: [AdminUpcomingBookingsService],
})
export class AdminUpcomingBookingsModule {}
