import { BookingController } from '@/booking/booking.controller';
import { BookingService } from '@/booking/booking.service';
import {
  BookingsModule,
  GuestsModule,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // StaffUsersModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { BookingTestimonialController } from '@/booking/booking-testimonial.controller';
import { BookingTestimonialService } from '@/booking/booking-testimonial.service';
import { AdminBookingController } from './admin-booking/admin-booking.controller';
import { AdminBookingService } from './admin-booking/admin-booking.service';

@Module({
  imports: [
    BookingsModule,
    GuestsModule,
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // StaffUsersModule,
  ],
  controllers: [
    BookingTestimonialController,
    BookingController,
    AdminBookingController,
  ],
  providers: [BookingService, BookingTestimonialService, AdminBookingService],
  exports: [BookingService, BookingTestimonialService, AdminBookingService],
})
export class BookingModule {}
