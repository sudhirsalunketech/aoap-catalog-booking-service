import {
  ActivitiesModule,
  BookingRequestsModule,
  BookingsModule,
  CartModule,
  ExportModule,
  GuestsModule,
  S3Module,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // StaffUsersModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { BookingTestimonialController } from '@/booking/booking-testimonial.controller';
import { BookingTestimonialService } from '@/booking/booking-testimonial.service';
import { BookingController } from '@/booking/booking.controller';
import { BookingService } from '@/booking/booking.service';
import { SystemConfigModule } from '@/common/system-config/system-config.module';
import { AdminBookingGuestModule } from './admin-booking-guest/admin-booking-guest.module';
import { AdminBookingPaymentsModule } from './admin-booking-payments/admin-booking-payments.module';
import { AdminBookingController } from './admin-booking/admin-booking.controller';
import { AdminBookingService } from './admin-booking/admin-booking.service';
import { AdminDashboardController } from './admin-dashboard/admin-dashboard.controller';
import { AdminDashboardModule } from './admin-dashboard/admin-dashboard.module';
import { AdminDashboardService } from './admin-dashboard/admin-dashboard.service';
import { AdminUpcomingBookingsModule } from './admin-upcoming-bookings/admin-upcoming-bookings.module';
import { BookingUnitGuestController } from './booking-unit-guest.controller';
import { AdminTestimonialsModule } from './admin-testimonials/admin-testimonials.module';
import { AdminFrontDeskModule } from './admin-front-desk/admin-front-desk.module';
import { BookingRequestsModule as CatalogBookingRequestsModule } from './booking-requests/booking-requests.module';
import { AdminBookingPricingModule } from './admin-booking-pricing/admin-booking-pricing.module';

@Module({
  imports: [
    BookingsModule,
    BookingRequestsModule,
    CatalogBookingRequestsModule,
    CartModule,
    GuestsModule,
    S3Module,
    SystemConfigModule,
    AdminBookingGuestModule,
    AdminBookingPaymentsModule,
    AdminDashboardModule,
    AdminUpcomingBookingsModule,
    AdminTestimonialsModule,
    ActivitiesModule,
    AdminFrontDeskModule,
    ExportModule,
    AdminBookingPricingModule,
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // StaffUsersModule,
  ],
  controllers: [
    BookingTestimonialController,
    BookingController,
    AdminBookingController,
    AdminDashboardController,
    BookingUnitGuestController,
  ],
  providers: [
    BookingService,
    BookingTestimonialService,
    AdminBookingService,
    AdminDashboardService,
  ],
  exports: [BookingService, BookingTestimonialService, AdminBookingService],
})
export class BookingModule {}
