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
import type { Request } from 'express';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  BookingRequestListFilterDto,
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  UpdateBookingRequestDto,
  UpdateBookingRequestNestedDto,
} from '@aoap/aoap-data-layer';
import { BookingRequestsService } from './booking-requests.service';
import { resolveGuestIdFromRequest } from './guest-auth.util';

@ApiTags('Booking Requests (Special)')
@ApiBearerAuth('JWT-auth')
@ApiExtraModels(
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  UpdateBookingRequestDto,
  UpdateBookingRequestNestedDto,
)
@Controller('booking-requests')
export class BookingRequestsController {
  constructor(
    private readonly bookingRequestsService: BookingRequestsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create special booking request',
    description:
      'Requires Bearer token (same auth as GET /api/booking/my-bookings). Inserts into `booking_request_master` only (`SPECIAL`, `PENDING`). Does not update `bookings.special_requests`.',
  })
  @ApiResponse({ status: 201, description: 'Special booking request created' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized — missing or invalid Bearer token',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden — booking does not belong to authenticated guest',
  })
  async create(
    @Req() req: Request,
    @Body() dto: CreateBookingRequestNestedDto,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.create(dto, guestId);
    return { statusCode: HttpStatus.CREATED, ...result };
  }

  @Get()
  @ApiOperation({
    summary: 'List special booking requests for authenticated guest',
    description:
      'Requires Bearer token. Returns only SPECIAL requests for bookings owned by the logged-in guest. Optional filters: bookingId, bookingRequestStatus, q, page, limit.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated special booking requests',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized — missing or invalid Bearer token',
  })
  async findAll(
    @Req() req: Request,
    @Query() query: BookingRequestListFilterDto,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.findAll(query, guestId);
    return {
      statusCode: HttpStatus.OK,
      message: 'Special booking requests retrieved successfully',
      ...result,
    };
  }

  @Get('by-booking-code/:bookingCode')
  @ApiOperation({
    summary: 'Get special booking requests by booking code',
    description:
      'Requires Bearer token. Returns all SPECIAL rows from `booking_request_master` for the given booking code. Guest must own the booking.',
  })
  @ApiParam({
    name: 'bookingCode',
    description: 'Booking code (e.g. A1B2C3)',
    example: 'BK1234',
  })
  @ApiResponse({
    status: 200,
    description: 'Special booking requests for the booking',
    schema: {
      example: {
        statusCode: 200,
        message: 'Special booking requests retrieved successfully',
        bookingId: '5',
        bookingCode: 'BK1234',
        total: 1,
        data: [
          {
            bookingRequestId: '42',
            bookingId: '5',
            bookingRequestType: 'SPECIAL',
            bookingRequestStatus: 'PENDING',
            bookingRequestSubject: 'Special Request',
            bookingRequestMessage: 'Anniversary celebration',
            specialRequestEarlyArrival: true,
            specialRequestSpecialOccasion: false,
            specialRequestDietary: true,
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async findByBookingCode(
    @Req() req: Request,
    @Param('bookingCode') bookingCode: string,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.findByBookingCode(
      bookingCode,
      guestId,
    );
    return {
      statusCode: HttpStatus.OK,
      message: 'Special booking requests retrieved successfully',
      ...result,
    };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get special booking request by ID',
    description:
      'Requires Bearer token. Guest may only access their own booking requests.',
  })
  @ApiParam({ name: 'id', description: 'booking_request_id', example: '1' })
  @ApiResponse({ status: 200, description: 'Special booking request found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Not found or not SPECIAL type' })
  async findOne(@Req() req: Request, @Param('id') id: string) {
    const guestId = resolveGuestIdFromRequest(req);
    const data = await this.bookingRequestsService.findOne(id, guestId);
    return {
      statusCode: HttpStatus.OK,
      message: 'Special booking request retrieved successfully',
      data,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update special booking request',
    description:
      'Requires Bearer token. Updates `booking_request_master` only; does not update `bookings.special_requests`.',
  })
  @ApiParam({ name: 'id', description: 'booking_request_id', example: '1' })
  @ApiResponse({ status: 200, description: 'Updated successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateBookingRequestNestedDto,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.update(id, dto, guestId);
    return { statusCode: HttpStatus.OK, ...result };
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete special booking request',
    description: 'Requires Bearer token.',
  })
  @ApiParam({ name: 'id', description: 'booking_request_id', example: '1' })
  @ApiResponse({ status: 200, description: 'Deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async remove(@Req() req: Request, @Param('id') id: string) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.remove(id, guestId);
    return { statusCode: HttpStatus.OK, ...result };
  }
}
