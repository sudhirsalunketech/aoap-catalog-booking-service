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
} from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  BookingRequestListFilterDto,
  BookingRequestRaiseType,
  BookingRequestStatus,
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  UpdateBookingRequestDto,
  UpdateBookingRequestNestedDto,
} from '@aoap/aoap-data-layer';
import { BookingRequestsService } from './booking-requests.service';

@ApiTags('Booking Requests')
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
    summary: 'Create booking request (nested special-request payload)',
    description:
      'Accepts `{ bookingId, bookingRequest }`. This POST also stores merged JSON in `bookings.special_requests`.',
  })
  @ApiResponse({
    status: 201,
    description: 'Booking request created successfully',
    schema: {
      example: {
        statusCode: 201,
        message: 'Booking request created successfully',
        requestBodyExample: {
          bookingId: '5',
          bookingRequest: {
            specialRequestEarlyArrival: true,
            specialRequestSpecialOccasion: false,
            specialRequestDietary: true,
            specialRequestIataNumber: 'AI123',
            specialRequestEstimatedArrivalTime: '3:00 PM',
            specialRequestMemorableStay:
              'We are celebrating our anniversary — a quiet table recommendation would be lovely.',
          },
        },
        data: {
          bookingRequestId: '1',
          bookingId: '5',
          bookingRequestSubject: 'Special Request',
          bookingRequestMessage:
            'We are celebrating our anniversary — a quiet table recommendation would be lovely.',
          bookingRequestStatus: BookingRequestStatus.SUBMITTED,
          bookingRequestRaiseType: BookingRequestRaiseType.GUEST,
          specialRequestEarlyArrival: true,
          specialRequestSpecialOccasion: false,
          specialRequestDietary: true,
          specialRequestIataNumber: 'AI123',
          specialRequestEstimatedArrival: null,
          bookingRequestDate: '2025-12-19T00:00:00Z',
          createdAt: '2025-12-19T00:00:00Z',
          updatedAt: '2025-12-19T00:00:00Z',
        },
        bookingSpecialRequestsJsonExample: {
          earlyArrival: true,
          specialOccasion: false,
          dietarySpecifications: true,
          memorableStayRequest:
            'Quiet room on a high floor for our anniversary.',
          iataNumber: '12345678',
          estimatedArrivalTime: '3:00 PM',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing JWT token',
  })
  async create(@Body() dto: CreateBookingRequestNestedDto) {
    const result = await this.bookingRequestsService.create(dto);
    return {
      statusCode: HttpStatus.CREATED,
      ...result,
    };
  }

  @Get()
  @ApiOperation({
    summary: 'Get all booking requests with filters and pagination',
    description:
      'Retrieve a paginated list of booking requests. Filter by guest ID, booking ID, status, etc.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated booking request list retrieved successfully',
    schema: {
      example: {
        statusCode: 200,
        message: 'Booking requests retrieved successfully',
        data: [
          {
            bookingRequestId: '1',
            bookingId: '5',
            bookingRequestSubject: 'Room Service Request',
            bookingRequestStatus: BookingRequestStatus.SUBMITTED,
            bookingRequestRaiseType: BookingRequestRaiseType.GUEST,
            specialRequestEarlyArrival: true,
            specialRequestSpecialOccasion: false,
            specialRequestDietary: false,
            specialRequestIataNumber: 'AI123',
            specialRequestEstimatedArrival: '2025-12-24T18:30:00Z',
            createdAt: '2025-12-19T00:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing JWT token',
  })
  async findAll(@Query() query: BookingRequestListFilterDto) {
    const result = await this.bookingRequestsService.findAll(query);
    return {
      statusCode: HttpStatus.OK,
      ...result,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a booking request by ID' })
  @ApiParam({
    name: 'id',
    description: 'Booking Request ID',
    example: '1',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking request retrieved successfully',
    schema: {
      example: {
        statusCode: 200,
        message: 'Booking request retrieved successfully',
        data: {
          bookingRequestId: '1',
          bookingId: '5',
          bookingRequestSubject: 'Room Service Request',
          bookingRequestMessage: 'Please provide extra towels',
          bookingRequestStatus: BookingRequestStatus.SUBMITTED,
          bookingRequestRaiseType: BookingRequestRaiseType.GUEST,
          bookingRequestRaiseBy: '10',
          bookingDate: '2025-12-25T10:00:00Z',
          specialRequestEarlyArrival: true,
          specialRequestSpecialOccasion: false,
          specialRequestDietary: true,
          specialRequestIataNumber: 'AI123',
          specialRequestEstimatedArrival: '2025-12-24T18:30:00Z',
          createdAt: '2025-12-19T00:00:00Z',
          updatedAt: '2025-12-19T00:00:00Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Booking request not found',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing JWT token',
  })
  async findOne(@Param('id') id: string) {
    const data = await this.bookingRequestsService.findOne(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Booking request retrieved successfully',
      data,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update a booking request',
    description:
      'Path `id` is the **booking request** id. Body must include `bookingId` (must match that request’s booking) and `bookingRequest` with the fields to change (see `UpdateBookingRequestNestedDto`). Updates `booking_request_master` and merged JSON on `bookings.special_requests`.',
  })
  @ApiParam({
    name: 'id',
    description: 'Booking Request ID',
    example: '1',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking request updated successfully',
    schema: {
      example: {
        statusCode: 200,
        message: 'Booking request updated successfully',
        requestBodyExample: {
          bookingId: '5',
          bookingRequest: {
            specialRequestEarlyArrival: true,
            specialRequestSpecialOccasion: false,
            specialRequestDietary: true,
            specialRequestIataNumber: 'AI123',
            specialRequestEstimatedArrivalTime: '3:00 PM',
            specialRequestMemorableStay:
              'We are celebrating our anniversary — a quiet table recommendation would be lovely.',
          },
        },
        data: {
          bookingRequestId: '1',
          bookingRequestSubject: 'Updated Room Service Request',
          bookingRequestStatus: BookingRequestStatus.IN_PROGRESS,
          specialRequestEarlyArrival: true,
          specialRequestSpecialOccasion: true,
          specialRequestDietary: false,
          specialRequestIataNumber: 'AI123',
          specialRequestEstimatedArrival: '2026-12-24T18:30:00.000Z',
        },
        bookingSpecialRequestsJsonExample: {
          earlyArrival: true,
          specialOccasion: true,
          dietarySpecifications: false,
          memorableStayRequest: 'Late checkout if possible.',
          iataNumber: '12345678',
          estimatedArrivalTime: '4:30 PM',
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Booking request not found',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing JWT token',
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBookingRequestNestedDto,
  ) {
    const result = await this.bookingRequestsService.update(id, dto);
    return {
      statusCode: HttpStatus.OK,
      ...result,
    };
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a booking request',
    description: 'Permanently delete a booking request from the system.',
  })
  @ApiParam({
    name: 'id',
    description: 'Booking Request ID',
    example: '1',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking request deleted successfully',
    schema: {
      example: {
        statusCode: 200,
        message: 'Booking request deleted successfully',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Booking request not found',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing JWT token',
  })
  async remove(@Param('id') id: string) {
    const result = await this.bookingRequestsService.remove(id);
    return {
      statusCode: HttpStatus.OK,
      ...result,
    };
  }
}
