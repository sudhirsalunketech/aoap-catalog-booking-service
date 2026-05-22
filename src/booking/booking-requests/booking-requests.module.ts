import {
  BookingRequestsModule as DataLayerBookingRequestsModule,
  BookingsModule,
  GuestsModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { BookingRequestsController } from './booking-requests.controller';
import { BookingRequestsService } from './booking-requests.service';

@Module({
  imports: [DataLayerBookingRequestsModule, BookingsModule, GuestsModule],
  controllers: [BookingRequestsController],
  providers: [BookingRequestsService],
})
export class BookingRequestsModule {}
