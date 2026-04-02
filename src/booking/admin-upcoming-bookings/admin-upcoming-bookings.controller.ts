import { ExportRequestDto, GetUpcomingBookingDto } from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminUpcomingBookingsService } from './admin-upcoming-bookings.service';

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

  @Post('export')
  async export(
    @Query() query: GetUpcomingBookingDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminUpcomingBookingsService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
