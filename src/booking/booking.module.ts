import { BookingController } from '@/booking/booking.controller';
import { BookingService } from '@/booking/booking.service';
import { BookingsModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { BookingTestimonialController } from '@/booking/booking-testimonial.controller';
import { BookingTestimonialService } from '@/booking/booking-testimonial.service';

@Module({
  imports: [BookingsModule],
  controllers: [BookingTestimonialController, BookingController],
  providers: [BookingService, BookingTestimonialService],
  exports: [BookingService, BookingTestimonialService],
})
export class BookingModule {}
