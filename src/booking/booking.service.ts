import {
  BookingListFilterDto,
  BookingsRepo,
  UserBookingListDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class BookingService {
  private readonly context = BookingService.name;

  constructor(
    private readonly bookingsRepo: BookingsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getAdminBookings(filters: BookingListFilterDto) {
    this.logger.log('Fetching admin booking list', this.context, { filters });
    return this.bookingsRepo.getBookingList(filters);
  }

  async getUserBookings(guestId: number | string): Promise<UserBookingListDto> {
    this.logger.log('Fetching user bookings', this.context, { guestId });
    return this.bookingsRepo.getUserBookings(guestId);
  }
}
