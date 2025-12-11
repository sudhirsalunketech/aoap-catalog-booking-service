import { BookingController } from '@/booking/booking.controller';
import { BookingService } from '@/booking/booking.service';
import { BookingsModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';

@Module({
  imports: [BookingsModule],
  controllers: [BookingController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
