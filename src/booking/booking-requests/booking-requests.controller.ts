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
  ApiBody,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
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
    summary: 'Create booking request (public)',
    description:
      'No authentication required. The booking must exist, be active, and have paid or partially paid status (CONFIRMED, PARTIALLY_CONFIRMED, CHECKED_IN, or CHECKED_OUT). Two body shapes: (1) SPECIAL — `{ bookingId, bookingRequest: { … } }` for check-in special requests; (2) NORMAL — `{ bookingCode, subject, message }` for account update requests.',
  })
  @ApiBody({
    description:
      'Request body (choose one shape). SPECIAL: numeric `bookingId` plus nested `bookingRequest` (booleans, optional IATA/ETA, required memorable stay). NORMAL: `bookingCode` with `subject` and `message` for account-update requests.',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(CreateBookingRequestNestedDto) },
        { $ref: getSchemaPath(CreateOrUpdateSpecialRequestBodyDto) },
      ],
    },
    examples: {
      special: {
        summary: 'SPECIAL — check-in special request',
        value: {
          bookingId: '5',
          bookingRequest: {
            specialRequestEarlyArrival: true,
            specialRequestSpecialOccasion: false,
            specialRequestDietary: true,
            specialRequestIataNumber: 'AI123',
            specialRequestEstimatedArrivalTime: '3:00 PM',
            specialRequestEstimatedArrival: '2025-12-24T18:30:00.000Z',
            specialRequestMemorableStay:
              'We are celebrating our anniversary — a quiet table recommendation would be lovely.',
          },
        },
      },
      normal: {
        summary: 'NORMAL — account update request',
        value: {
          bookingCode: 'BK1234',
          subject: 'Update contact email',
          message: 'Please change my email to guest@example.com.',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Booking request created' })
  @ApiResponse({
    status: 201,
    description: 'Booking request created',
    schema: {
      example: {
        statusCode: 201,
        success: true,
        message: 'Special booking request created successfully',
        data: {
          bookingRequestId: '42',
          bookingId: '5',
          bookingRequestType: 'SPECIAL',
          bookingRequestStatus: 'PENDING',
          bookingRequestSubject: 'Special Request',
          specialRequestEarlyArrival: true,
          specialRequestEstimatedArrival: '2025-12-24T18:30:00.000Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description:
      'Booking not available or payment not completed (must be paid or partially paid)',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found for the given booking id or code',
  })
  async create(
    @Body()
    body: CreateBookingRequestNestedDto | CreateOrUpdateSpecialRequestBodyDto,
  ) {
    const isGuestUpdate =
      'bookingCode' in body &&
      'subject' in body &&
      'message' in body &&
      !('bookingRequest' in body);

    const result = isGuestUpdate
      ? await this.bookingRequestsService.createGuestUpdate(
          body as CreateOrUpdateSpecialRequestBodyDto,
        )
      : await this.bookingRequestsService.create(
          body as CreateBookingRequestNestedDto,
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
      'Requires Bearer token. Body must include `bookingId` (validated: booking exists, belongs to guest, and matches this request) plus nested `bookingRequest` with at least one field. Updates `booking_request_master` only.',
  })
  @ApiParam({ name: 'id', description: 'booking_request_id', example: '1' })
  @ApiBody({
    type: UpdateBookingRequestNestedDto,
    description:
      'Required `bookingId` and nested `bookingRequest` (at least one updatable field).',
    examples: {
      updateSpecial: {
        summary: 'Update special request fields',
        value: {
          bookingId: '5',
          bookingRequest: {
            specialRequestEarlyArrival: true,
            specialRequestMemorableStay:
              'Updated: we would love a quiet table for our anniversary.',
            specialRequestEstimatedArrival: '2025-12-24T18:30:00.000Z',
          },
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Updated successfully' })
  @ApiResponse({
    status: 400,
    description:
      'Validation failed (missing/invalid bookingId, empty bookingRequest, or bookingId mismatch)',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({
    status: 404,
    description: 'Booking or special request not found',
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
