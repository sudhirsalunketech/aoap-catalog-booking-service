import {
  BookingUpcomingRepo,
  GetUpcomingBookingDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminUpcomingBookingsService {
  private readonly context = AdminUpcomingBookingsService.name;

  constructor(
    private readonly bookingUpcomingRepo: BookingUpcomingRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getUpcomingBookings(dto: GetUpcomingBookingDto) {
    this.logger.log('Fetching upcoming bookings...', this.context, dto);

    const result = await this.bookingUpcomingRepo.getUpcomingBookings(dto);

    this.logger.log(
      'Fetched upcoming bookings successfully',
      this.context,
      result,
    );

    return {
      success: true,
      message: 'Upcoming bookings fetched successfully',
      ...result,
    };
  }
}
