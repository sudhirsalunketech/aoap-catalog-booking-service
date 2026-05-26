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
  BookingRequestType,
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  CreateOrUpdateSpecialRequestBodyDto,
  UpdateBookingRequestDto,
  UpdateBookingRequestNestedDto,
} from '@aoap/aoap-data-layer';
import { BookingRequestsService } from './booking-requests.service';
import { resolveGuestIdFromRequest } from './guest-auth.util';

@ApiTags('Booking Requests')
@ApiBearerAuth('JWT-auth')
@ApiExtraModels(
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  CreateOrUpdateSpecialRequestBodyDto,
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
    summary: 'Create booking request',
    description:
      'Requires Bearer token. Two body shapes: (1) SPECIAL — `{ bookingId, bookingRequest: { … } }` for check-in special requests; (2) NORMAL — `{ bookingCode, subject, message }` for account update requests.',
  })
  @ApiResponse({ status: 201, description: 'Booking request created' })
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
    @Body()
    body: CreateBookingRequestNestedDto | CreateOrUpdateSpecialRequestBodyDto,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const isGuestUpdate =
      'bookingCode' in body &&
      'subject' in body &&
      'message' in body &&
      !('bookingRequest' in body);

    const result = isGuestUpdate
      ? await this.bookingRequestsService.createGuestUpdate(
          body as CreateOrUpdateSpecialRequestBodyDto,
          guestId,
        )
      : await this.bookingRequestsService.create(
          body as CreateBookingRequestNestedDto,
          guestId,
        );

    return { statusCode: HttpStatus.CREATED, ...result };
  }

  @Get()
  @ApiOperation({
    summary: 'List booking requests for authenticated guest',
    description:
      'Requires Bearer token. Returns rows from `booking_request_master` for the guest’s bookings. Optional filters: bookingId, bookingRequestStatus, bookingRequestType (SPECIAL | NORMAL), q, page, limit. Omit bookingRequestType to list all types (Request Status table).',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated booking requests',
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
      message: 'Booking requests retrieved successfully',
      ...result,
    };
  }

  @Get('by-booking-code/:bookingCode')
  @ApiOperation({
    summary: 'Get booking requests by booking code',
    description:
      'Requires Bearer token. Returns rows from `booking_request_master` for the booking code. Optional query bookingRequestType=SPECIAL|NORMAL; omit to return all types.',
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
    @Query('bookingRequestType') bookingRequestType?: BookingRequestType,
  ) {
    const guestId = resolveGuestIdFromRequest(req);
    const result = await this.bookingRequestsService.findByBookingCode(
      bookingCode,
      guestId,
      bookingRequestType,
    );
    return {
      statusCode: HttpStatus.OK,
      message: 'Booking requests retrieved successfully',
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
