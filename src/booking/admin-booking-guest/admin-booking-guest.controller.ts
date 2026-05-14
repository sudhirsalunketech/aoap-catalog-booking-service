import {
  CreateBookingGuestDto,
  UpdateBookingGuestDto,
  UpdateBookingGuestWaiverDto,
  BookingGuest,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminBookingGuestService } from './admin-booking-guest.service';

@ApiTags('Admin Booking Guest')
@Controller('admin/booking/guest-info')
// TODO: Uncomment below guards after testing
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
export class AdminBookingGuestController {
  constructor(
    private readonly adminBookingGuestService: AdminBookingGuestService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a new booking guest',
    description:
      'Creates a new booking guest record for a specific booking unit. The guest information will be stored in the booking_guests table.',
  })
  @ApiBody({
    type: CreateBookingGuestDto,
    description: 'Booking guest data to create',
    examples: {
      example1: {
        summary: 'Create booking guest with all fields',
        value: {
          bookingUnitId: '123',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '+1234567890',
          type: 'ADULT',
          createdBy: 'admin',
        },
      },
      example2: {
        summary: 'Create booking guest with minimal fields',
        value: {
          bookingUnitId: '123',
          firstName: 'Jane',
          type: 'CHILD',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Booking guest created successfully',
    schema: {
      type: 'object',
      example: {
        bookingGuestId: '456',
        bookingUnitId: '123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        phone: '+1234567890',
        type: 'ADULT',
        isActive: true,
        waiverSigned: false,
        createdAt: '2025-01-15T10:30:00.000Z',
        updatedAt: '2025-01-15T10:30:00.000Z',
        createdBy: 'admin',
        updatedBy: null,
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed or booking unit not found',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking unit not found',
  })
  async createBookingGuest(
    @Body() dto: CreateBookingGuestDto,
  ): Promise<BookingGuest> {
    this.logger.log('Creating booking guest via admin', this.constructor.name, {
      bookingUnitId: dto.bookingUnitId,
      firstName: dto.firstName,
    });

    return await this.adminBookingGuestService.createBookingGuest(dto);
  }

  @Patch(':bookingGuestId/waiver')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update waiver signed status for a booking guest',
    description:
      'Sets booking.booking_guests.waiver_signed for the given booking guest ID.',
  })
  @ApiParam({
    name: 'bookingGuestId',
    description: 'Booking guest ID',
    example: '456',
  })
  @ApiBody({ type: UpdateBookingGuestWaiverDto })
  @ApiResponse({
    status: 200,
    description: 'Waiver status updated',
  })
  @ApiResponse({ status: 404, description: 'Booking guest not found' })
  async updateBookingGuestWaiver(
    @Param('bookingGuestId') bookingGuestId: string,
    @Body() body: UpdateBookingGuestWaiverDto,
  ): Promise<BookingGuest> {
    this.logger.log(
      'Updating booking guest waiver via admin',
      this.constructor.name,
      {
        bookingGuestId,
        waiverSigned: body.waiverSigned,
      },
    );

    return await this.adminBookingGuestService.updateBookingGuest({
      bookingGuestId,
      waiverSigned: body.waiverSigned,
      updatedBy: body.updatedBy,
    });
  }

  @Put(':bookingGuestId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update an existing booking guest',
    description:
      'Updates an existing booking guest record. Only provided fields will be updated.',
  })
  @ApiParam({
    name: 'bookingGuestId',
    description: 'Booking guest ID to update',
    example: '456',
  })
  @ApiBody({
    type: UpdateBookingGuestDto,
    description: 'Booking guest data to update',
    examples: {
      example1: {
        summary: 'Update booking guest email and phone',
        value: {
          bookingGuestId: '456',
          email: 'newemail@example.com',
          phone: '+9876543210',
          updatedBy: 'admin',
        },
      },
      example2: {
        summary: 'Update booking guest name',
        value: {
          bookingGuestId: '456',
          firstName: 'Jane',
          lastName: 'Smith',
          updatedBy: 'admin',
        },
      },
      example3: {
        summary: 'Deactivate booking guest',
        value: {
          bookingGuestId: '456',
          isActive: false,
          updatedBy: 'admin',
        },
      },
      examplt4: {
        summary: 'Change guest Cabin/Unit',
        value: {
          bookingUnitId: '1',
          bookingGuestId: '456',
          isActive: false,
          updatedBy: 'admin',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Booking guest updated successfully',
    schema: {
      type: 'object',
      example: {
        bookingGuestId: '456',
        bookingUnitId: '123',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'newemail@example.com',
        phone: '+9876543210',
        type: 'ADULT',
        isActive: true,
        waiverSigned: false,
        createdAt: '2025-01-15T10:30:00.000Z',
        updatedAt: '2025-01-15T11:00:00.000Z',
        createdBy: 'admin',
        updatedBy: 'admin',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking guest not found',
  })
  async updateBookingGuest(
    @Param('bookingGuestId') bookingGuestId: string,
    @Body() dto: UpdateBookingGuestDto,
  ): Promise<BookingGuest> {
    this.logger.log('Updating booking guest via admin', this.constructor.name, {
      bookingGuestId,
    });

    // Ensure bookingGuestId in DTO matches the path parameter
    dto.bookingGuestId = bookingGuestId;

    return await this.adminBookingGuestService.updateBookingGuest(dto);
  }

  @Get(':bookingGuestId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get booking guest by ID',
    description: 'Retrieves a booking guest record by its ID.',
  })
  @ApiParam({
    name: 'bookingGuestId',
    description: 'Booking guest ID',
    example: '456',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking guest found',
    schema: {
      type: 'object',
      example: {
        bookingGuestId: '456',
        bookingUnitId: '123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        phone: '+1234567890',
        type: 'ADULT',
        isActive: true,
        waiverSigned: false,
        createdAt: '2025-01-15T10:30:00.000Z',
        updatedAt: '2025-01-15T10:30:00.000Z',
        createdBy: 'admin',
        updatedBy: null,
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Booking guest not found',
  })
  async getBookingGuest(
    @Param('bookingGuestId') bookingGuestId: string,
  ): Promise<BookingGuest> {
    this.logger.log('Getting booking guest via admin', this.constructor.name, {
      bookingGuestId,
    });

    return await this.adminBookingGuestService.getBookingGuest(bookingGuestId);
  }

  @Get('unit/:bookingUnitId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all booking guests for a booking unit',
    description:
      'Retrieves all active booking guest records for a specific booking unit.',
  })
  @ApiParam({
    name: 'bookingUnitId',
    description: 'Booking unit ID',
    example: '123',
  })
  @ApiResponse({
    status: 200,
    description: 'List of booking guests',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        example: {
          bookingGuestId: '456',
          bookingUnitId: '123',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '+1234567890',
          type: 'ADULT',
          isActive: true,
          waiverSigned: false,
          createdAt: '2025-01-15T10:30:00.000Z',
          updatedAt: '2025-01-15T10:30:00.000Z',
        },
      },
    },
  })
  async getBookingGuestsByUnit(
    @Param('bookingUnitId') bookingUnitId: string,
  ): Promise<BookingGuest[]> {
    this.logger.log(
      'Getting booking guests by unit via admin',
      this.constructor.name,
      {
        bookingUnitId,
      },
    );

    return await this.adminBookingGuestService.getBookingGuestsByUnit(
      bookingUnitId,
    );
  }
}
