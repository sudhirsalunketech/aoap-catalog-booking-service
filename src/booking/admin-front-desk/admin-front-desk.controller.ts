import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { AdminFrontDeskService } from './admin-front-desk.service';
import {
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindWhoIsInTheParkBookingsDto,
  UpdateFrontDeskBookingStatusDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Admin Front Desk')
@Controller('admin/front-desk')
export class AdminFrontDeskController {
  constructor(private readonly adminfrontDeskService: AdminFrontDeskService) {}

  @Get('arrivals')
  async getArrivalBookings(@Query() dto: FindArrivalBookingsDto) {
    return this.adminfrontDeskService.getArrivalBookings(dto);
  }

  @Get('departures')
  async getDepartureBookings(@Query() dto: FindDepartureBookingsDto) {
    return this.adminfrontDeskService.getDepartureBookings(dto);
  }

  @Get('who-is-in-the-park')
  async getWhoIsInThePark(@Query() dto: FindWhoIsInTheParkBookingsDto) {
    return this.adminfrontDeskService.getWhoIsInThePark(dto);
  }

  @Put('update-status')
  async updateFrontDeskBookingStatus(
    @Body() dto: UpdateFrontDeskBookingStatusDto,
  ) {
    return this.adminfrontDeskService.updateFrontDeskBookingStatus(dto);
  }
}
