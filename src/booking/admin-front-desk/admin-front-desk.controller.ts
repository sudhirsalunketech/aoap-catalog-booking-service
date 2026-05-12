import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Post, Put, Query, Res } from '@nestjs/common';
import { AdminFrontDeskService } from './admin-front-desk.service';
import {
  ExportRequestDto,
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindWhoIsInTheParkBookingsDto,
  UpdateFrontDeskBookingStatusDto,
} from '@aoap/aoap-data-layer';
import { type Response } from 'express';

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

  @Post('arrivals/export')
  async exportArrivals(
    @Query() query: FindArrivalBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportArrivals(
      query,
      body,
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }

  @Post('departures/export')
  async exportDepartures(
    @Query() query: FindDepartureBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportDepartures(
      query,
      body,
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }

  @Post('who-is-in-the-park/export')
  async exportWhoIsInThePark(
    @Query() query: FindWhoIsInTheParkBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportWhoIsInThePark(
      query,
      body,
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
