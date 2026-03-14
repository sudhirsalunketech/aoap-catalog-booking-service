import { Controller, Get, Query } from '@nestjs/common';
import { AdminUpcomingBookingsService } from './admin-upcoming-bookings.service';
import { GetUpcomingBookingDto } from '@aoap/aoap-data-layer';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Admin Upcoming Bookings')
@Controller('admin/booking/upcoming-bookings')
export class AdminUpcomingBookingsController {
  constructor(
    private readonly adminUpcomingBookingsService: AdminUpcomingBookingsService,
  ) {}

  @Get('')
  async getUpcomingBookings(@Query() dto: GetUpcomingBookingDto) {
    return await this.adminUpcomingBookingsService.getUpcomingBookings(dto);
  }
}
