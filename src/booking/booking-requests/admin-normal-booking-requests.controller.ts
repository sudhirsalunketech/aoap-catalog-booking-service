import {
  AdminCreateNormalBookingRequestDto,
  AdminUpdateNormalBookingRequestDto,
  BookingRequestListFilterDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { BookingRequestsService } from './booking-requests.service';
import { tryResolveStaffIdFromRequest } from './staff-auth.util';

@ApiTags('Admin Normal Booking Requests')
@ApiBearerAuth('JWT-auth')
@Controller('admin/booking/requests')
export class AdminNormalBookingRequestsController {
  constructor(
    private readonly bookingRequestsService: BookingRequestsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create normal booking request (admin/staff)',
    description:
      'Body: `{ bookingId, subject, message }`. Sets `bookingRequestType` to NORMAL and `bookingRequestRaiseType` to Staff.',
  })
  @ApiBody({ type: AdminCreateNormalBookingRequestDto })
  async create(
    @Req() req: Request,
    @Body() body: AdminCreateNormalBookingRequestDto,
  ) {
    const staffId = tryResolveStaffIdFromRequest(req);
    const result = await this.bookingRequestsService.createNormalForStaff(
      body,
      staffId,
    );
    return { statusCode: HttpStatus.CREATED, ...result };
  }

  @Get()
  @ApiOperation({
    summary: 'List normal booking requests (admin/staff)',
    description:
      'Paginated list of NORMAL requests from `booking_request_master`. Filters: bookingId, guestId, status, raiseType (Guest|Staff), q, page, limit.',
  })
  async findAll(@Query() query: BookingRequestListFilterDto) {
    const result =
      await this.bookingRequestsService.findAllNormalForAdmin(query);
    return {
      statusCode: HttpStatus.OK,
      message: 'Normal booking requests retrieved successfully',
      ...result,
    };
  }

  @Get('by-booking-code/:bookingCode')
  @ApiOperation({
    summary: 'Get normal booking requests by booking code (admin/staff)',
  })
  @ApiParam({ name: 'bookingCode', example: 'BK1234' })
  async findByBookingCode(@Param('bookingCode') bookingCode: string) {
    const result =
      await this.bookingRequestsService.findByBookingCodeNormalForAdmin(
        bookingCode,
      );
    return {
      statusCode: HttpStatus.OK,
      message: 'Normal booking requests retrieved successfully',
      ...result,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get normal booking request by ID (admin/staff)' })
  @ApiParam({ name: 'id', description: 'booking_request_id' })
  async findOne(@Param('id') id: string) {
    const data = await this.bookingRequestsService.findOneNormalForAdmin(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Normal booking request retrieved successfully',
      data,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update normal booking request (admin/staff)',
    description:
      'Body: `{ bookingId, subject?, message?, bookingRequestStatus? }`. At least one updatable field required.',
  })
  @ApiBody({ type: AdminUpdateNormalBookingRequestDto })
  async update(
    @Param('id') id: string,
    @Body() dto: AdminUpdateNormalBookingRequestDto,
  ) {
    const result = await this.bookingRequestsService.updateNormalForAdmin(
      id,
      dto,
    );
    return { statusCode: HttpStatus.OK, ...result };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete normal booking request (admin/staff)' })
  @ApiParam({ name: 'id', description: 'booking_request_id' })
  async remove(@Param('id') id: string) {
    const result = await this.bookingRequestsService.removeNormalForAdmin(id);
    return { statusCode: HttpStatus.OK, ...result };
  }
}
