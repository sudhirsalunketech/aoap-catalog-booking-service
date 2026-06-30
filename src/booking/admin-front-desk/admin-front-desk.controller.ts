import {
  ExportRequestDto,
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindWhoIsInTheParkBookingsDto,
  UpdateBookingUnitStatusDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Request, type Response } from 'express';
import { tryResolveStaffIdFromRequest } from '../booking-requests/staff-auth.util';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';
import { AdminFrontDeskService } from './admin-front-desk.service';

@ApiTags('Admin Front Desk')
@ApiBearerAuth('JWT-auth')
@Controller('admin/front-desk')
export class AdminFrontDeskController {
  constructor(private readonly adminfrontDeskService: AdminFrontDeskService) {}

  @Get('arrivals')
  @ApiOperation({ summary: 'List arrival bookings (admin/staff)' })
  async getArrivalBookings(@Query() dto: FindArrivalBookingsDto) {
    return this.adminfrontDeskService.getArrivalBookings(dto);
  }

  @Get('departures')
  @ApiOperation({ summary: 'List departure bookings (admin/staff)' })
  async getDepartureBookings(@Query() dto: FindDepartureBookingsDto) {
    return this.adminfrontDeskService.getDepartureBookings(dto);
  }

  @Get('who-is-in-the-park')
  @ApiOperation({ summary: 'List who is in the park bookings (admin/staff)' })
  async getWhoIsInThePark(@Query() dto: FindWhoIsInTheParkBookingsDto) {
    return this.adminfrontDeskService.getWhoIsInThePark(dto);
  }

  @Put('update-status')
  @ApiOperation({
    summary: 'Update front desk booking unit status (admin/staff)',
  })
  async updateFrontDeskBookingStatus(
    @Req() req: Request,
    @Body() dto: UpdateBookingUnitStatusDto,
  ) {
    const staffId = tryResolveStaffIdFromRequest(req);

    return this.adminfrontDeskService.updateFrontDeskBookingStatus({
      ...dto,
      userId: dto.userId ?? staffId,
    });
  }

  @Post('arrivals/export')
  @ApiOperation({ summary: 'Export arrival bookings (admin/staff)' })
  async exportArrivals(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindArrivalBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportArrivals(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }

  @Post('departures/export')
  @ApiOperation({ summary: 'Export departure bookings (admin/staff)' })
  async exportDepartures(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindDepartureBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportDepartures(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }

  @Post('who-is-in-the-park/export')
  @ApiOperation({ summary: 'Export who is in the park bookings (admin/staff)' })
  async exportWhoIsInThePark(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindWhoIsInTheParkBookingsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminfrontDeskService.exportWhoIsInThePark(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
