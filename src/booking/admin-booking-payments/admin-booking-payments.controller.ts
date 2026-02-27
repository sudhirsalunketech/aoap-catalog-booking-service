import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { AdminBookingPaymentsService } from './admin-booking-payments.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExportRequestDto } from '@aoap/aoap-data-layer';
import { FindAllBookingPaymentsDto } from './dto/find-all-booking-payments.dto';
import type { Response } from 'express';

@ApiTags('Admin Booking Payments')
@Controller('admin/booking/payments')
export class AdminBookingPaymentsController {
  constructor(
    private readonly adminBookingPaymentsService: AdminBookingPaymentsService,
  ) {}

  @Get('')
  @ApiOperation({
    summary: 'Get all booking payments',
    description:
      'Returns paginated list of all booking payments. Supports filtering by payment status, payment type, payment direction, start date, and end date.',
  })
  async getBookingPaymentsList(@Query() dto: FindAllBookingPaymentsDto) {
    return this.adminBookingPaymentsService.getBookingPaymentsList(dto);
  }

  @Post('export')
  @ApiOperation({
    summary: 'Export booking payments',
    description: 'Exports all booking payments to CSV or PDF format.',
  })
  async export(
    @Query() query: FindAllBookingPaymentsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.adminBookingPaymentsService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
