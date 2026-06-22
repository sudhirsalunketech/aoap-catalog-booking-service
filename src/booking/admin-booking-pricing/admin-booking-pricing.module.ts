import { Module } from '@nestjs/common';
import { BookingsModule, WinstonLoggingModule } from '@aoap/aoap-data-layer';

import { AdminBookingPricingService } from './admin-booking-pricing.service';
import { AdminBookingPricingController } from './admin-booking-pricing.controller';

@Module({
  imports: [WinstonLoggingModule, BookingsModule],
  providers: [AdminBookingPricingService],
  controllers: [AdminBookingPricingController],
})
export class AdminBookingPricingModule {}
