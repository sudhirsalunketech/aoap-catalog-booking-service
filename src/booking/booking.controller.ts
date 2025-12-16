import { BookingService } from '@/booking/booking.service';
import {
  BookingListFilterDto,
  UserBookingListDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  Controller,
  Get,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

@ApiTags('Booking')
@Controller('/booking')
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly logger: WinstonLogger,
  ) {}

  @Get('calendar/bookings')
  @ApiOperation({
    summary: 'Get all bookings for admin (with filters)',
    description:
      'Returns paginated list of all bookings. Supports filtering by date range, today, and status.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number (default: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Records per page (default: 20, max: 100)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    description:
      'Filter by booking status (e.g., PENDING, CONFIRMED, CHECKED_IN)',
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    description: 'Filter by check-in date from (ISO date format)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: String,
    description: 'Filter by check-in date to (ISO date format)',
  })
  @ApiQuery({
    name: 'today',
    required: false,
    type: Boolean,
    description: 'Filter bookings arriving today',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    description: 'Sort by field (default: bookingId)',
  })
  @ApiQuery({
    name: 'order',
    required: false,
    enum: ['ASC', 'DESC'],
    description: 'Sort order (default: DESC)',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated booking list',
    schema: {
      example: {
        data: [
          {
            bookingId: 1,
            guestFirstName: 'John',
            guestLastName: 'Doe',
            guestPhone: '555-1234',
            productName: 'Wet Cabin',
            unitCode: 'A3',
            arrivalDate: '2025-10-04',
            departureDate: '2025-10-09',
            nights: 5,
            occupants: 4,
            totalAmount: 725.5,
            balance: 725.5,
            status: 'PENDING',
            updatedAt: '2025-10-01T09:01:25Z',
          },
        ],
        total: 100,
        page: 1,
        limit: 20,
      },
    },
  })
  async getAdminBookings(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('today') today?: boolean,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: 'ASC' | 'DESC',
  ) {
    const filters: BookingListFilterDto = {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
      startDate,
      endDate,
      today: today === true || (today as any) === 'true',
      sortBy,
      order,
    };

    return this.bookingService.getAdminBookings(filters);
  }

  @Get('my-bookings')
  @ApiOperation({
    summary: 'Get current user booking history',
    description:
      'Returns active and past bookings for the authenticated user, including financial breakdown and product details.',
  })
  @ApiResponse({
    status: 200,
    description: 'Bookings list categorized by active and past',
    type: UserBookingListDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getMyBookings(@Req() req: Request) {
    const guestId = req.headers['x-aoap-sub'];

    if (!guestId) {
      this.logger.error(
        'User ID not found in request headers',
        new Error('User ID missing').stack,
        'BookingController',
        { headers: req.headers },
      );
      throw new UnauthorizedException('User not identified in headers');
    }

    return this.bookingService.getUserBookings(guestId as string);
  }
}
