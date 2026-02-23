import { Module } from '@nestjs/common';
import { AdminBookingPaymentsService } from './admin-booking-payments.service';
import { AdminBookingPaymentsController } from './admin-booking-payments.controller';
import { BookingsModule, ExportModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [BookingsModule, ExportModule],
  providers: [AdminBookingPaymentsService],
  controllers: [AdminBookingPaymentsController],
  exports: [AdminBookingPaymentsService],
})
export class AdminBookingPaymentsModule {}
