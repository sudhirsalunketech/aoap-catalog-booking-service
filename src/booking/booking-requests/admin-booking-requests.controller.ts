import {
  AdminCreateNormalBookingRequestDto,
  BookingRequestListFilterDto,
  BookingRequestType,
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  UpdateBookingRequestNestedDto,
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
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { BookingRequestsService } from './booking-requests.service';
import { tryResolveStaffIdFromRequest } from './staff-auth.util';

@ApiTags('Admin Booking Requests')
@ApiBearerAuth('JWT-auth')
@ApiExtraModels(
  BookingSpecialRequestsFormSchema,
  CreateBookingRequestNestedDto,
  CreateBookingRequestSpecialPayloadDto,
  AdminCreateNormalBookingRequestDto,
  UpdateBookingRequestNestedDto,
)
@Controller('admin/booking/special-requests')
export class AdminBookingRequestsController {
  constructor(
    private readonly bookingRequestsService: BookingRequestsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create special or normal booking request (admin/staff)',
    description:
      'SPECIAL: `{ bookingId, bookingRequest: { … } }` (check-in special request). NORMAL: `{ bookingId, subject, message }`. Sets `bookingRequestRaiseType` to Staff.',
  })
  @ApiBody({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(CreateBookingRequestNestedDto) },
        { $ref: getSchemaPath(AdminCreateNormalBookingRequestDto) },
      ],
    },
    examples: {
      special: {
        summary: 'SPECIAL — check-in special request (staff)',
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
              'Guest celebrating anniversary — quiet table preferred.',
          },
        },
      },
      normal: {
        summary: 'NORMAL — subject + message (staff)',
        value: {
          bookingId: '5',
          subject: 'Extra towels',
          message: 'Please provide 2 extra towels on arrival.',
        },
      },
    },
  })
  async create(
    @Req() req: Request,
    @Body()
    body: CreateBookingRequestNestedDto | AdminCreateNormalBookingRequestDto,
  ) {
    const staffId = tryResolveStaffIdFromRequest(req);

    const isNormal =
      'subject' in body && 'message' in body && !('bookingRequest' in body);

    const result = isNormal
      ? await this.bookingRequestsService.createNormalForStaff(
          body as AdminCreateNormalBookingRequestDto,
          staffId,
        )
      : await this.bookingRequestsService.createForStaff(
          body as CreateBookingRequestNestedDto,
          staffId,
        );

    return { statusCode: HttpStatus.CREATED, ...result };
  }

  @Get()
  @ApiOperation({
    summary: 'List booking requests (admin/staff)',
    description:
      'Paginated list from `booking_request_master`. Filters: bookingId, guestId, status, type (SPECIAL|NORMAL), raiseType (Guest|Staff), q, page, limit.',
  })
  async findAll(@Query() query: BookingRequestListFilterDto) {
    const result = await this.bookingRequestsService.findAllForAdmin(query);
    return {
      statusCode: HttpStatus.OK,
      message: 'Booking requests retrieved successfully',
      ...result,
    };
  }

  @Get('by-booking-code/:bookingCode')
  @ApiOperation({
    summary: 'Get booking requests by booking code (admin/staff)',
  })
  @ApiParam({ name: 'bookingCode', example: 'BK1234' })
  async findByBookingCode(
    @Param('bookingCode') bookingCode: string,
    @Query('bookingRequestType') bookingRequestType?: BookingRequestType,
  ) {
    const result = await this.bookingRequestsService.findByBookingCodeForAdmin(
      bookingCode,
      bookingRequestType,
    );
    return {
      statusCode: HttpStatus.OK,
      message: 'Booking requests retrieved successfully',
      ...result,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get special booking request by ID (admin/staff)' })
  @ApiParam({ name: 'id', description: 'booking_request_id' })
  async findOne(@Param('id') id: string) {
    const data = await this.bookingRequestsService.findOneForAdmin(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Special booking request retrieved successfully',
      data,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update special booking request (admin/staff)',
    description:
      'Body: `{ bookingId, bookingRequest: { … } }`. Can update status, memorable stay, arrival fields, etc.',
  })
  @ApiBody({ type: UpdateBookingRequestNestedDto })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBookingRequestNestedDto,
  ) {
    const result = await this.bookingRequestsService.updateForAdmin(id, dto);
    return { statusCode: HttpStatus.OK, ...result };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete special booking request (admin/staff)' })
  @ApiParam({ name: 'id', description: 'booking_request_id' })
  async remove(@Param('id') id: string) {
    const result = await this.bookingRequestsService.removeForAdmin(id);
    return { statusCode: HttpStatus.OK, ...result };
  }
}
