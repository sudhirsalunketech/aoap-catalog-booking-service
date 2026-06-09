import {
  AdminBookingCheckGuestDto,
  AdminBookingGuestDto,
  AdminBookingGuestResponseDto,
  AdminCreateBookingDto,
  AdminUpdateBookingDto,
  Booking,
  CancelBookingDto,
  CreateAdminHoldBookingDto,
  DeleteAdminHoldBookingDto,
  FindBookingHistoryDto,
  GenerateBookingUnitLockCodeDto,
  SendBookingDetailsDto,
  UserBookingFilter,
  UserBookingListFilterDto,
  UpdateAdminHoldBookingDto,
  UpdateBookingStatusDto,
  UpdateBookingUnitLockCodeDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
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
  Res,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ADMIN_GUEST_BOOKINGS_SUMMARY_EXAMPLE,
  AdminGuestBookingsSummaryResponseDto,
} from './dto/admin-guest-bookings-summary-response.dto';
import { AdminBookingService } from './admin-booking.service';

@ApiTags('Admin Booking')
@Controller('admin/booking')
// TODO: Uncomment below guards after testing
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
export class AdminBookingController {
  constructor(private readonly adminBookingService: AdminBookingService) {}

  @Get('check-guest')
  @ApiOperation({
    summary: 'Check if guest exists by email or mobile',
    description:
      'Fetches guest data if exists. Returns guest information with profile, past bookings (check-out before today), and active bookings (check-out today or later). Returns null guest and empty booking arrays when not found.',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    description: 'Email address to check',
    example: 'john.doe@example.com',
  })
  @ApiQuery({
    name: 'mobile',
    required: false,
    description: 'Mobile number to check',
    example: '+911234567890',
  })
  @ApiResponse({
    status: 200,
    description:
      'Guest found or not found. When guest exists, includes past and active bookings.',
    schema: {
      type: 'object',
      properties: {
        exists: { type: 'boolean', example: true },
        guest: {
          type: 'object',
          nullable: true,
          properties: {
            guestId: { type: 'string', example: 'g12345' },
            email: { type: 'string', example: 'john.doe@example.com' },
            mobile: { type: 'string', example: '+911234567890' },
            firstName: { type: 'string', example: 'John', nullable: true },
            lastName: { type: 'string', example: 'Doe', nullable: true },
          },
        },
        pastBookings: {
          type: 'array',
          description: 'Guest past bookings (check-out date before today)',
          items: {
            type: 'object',
            properties: {
              bookingId: { type: 'number' },
              status: { type: 'string' },
              checkInDate: { type: 'string', format: 'date-time' },
              checkOutDate: { type: 'string', format: 'date-time' },
              totalGuests: { type: 'number' },
              nights: { type: 'number' },
              days: { type: 'number' },
              isBalancePaid: { type: 'boolean' },
              financials: { type: 'object' },
              rewardPointsEarned: { type: 'number' },
              items: { type: 'array' },
            },
          },
        },
        activeBookings: {
          type: 'array',
          description: 'Guest active bookings (check-out date today or later)',
          items: {
            type: 'object',
            properties: {
              bookingId: { type: 'number' },
              status: { type: 'string' },
              checkInDate: { type: 'string', format: 'date-time' },
              checkOutDate: { type: 'string', format: 'date-time' },
              totalGuests: { type: 'number' },
              nights: { type: 'number' },
              days: { type: 'number' },
              isBalancePaid: { type: 'boolean' },
              financials: { type: 'object' },
              rewardPointsEarned: { type: 'number' },
              items: { type: 'array' },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - neither email nor mobile provided',
  })
  async checkGuest(@Query() query: AdminBookingCheckGuestDto) {
    if (!query.email && !query.mobile) {
      throw new BadRequestException('Either email or mobile must be provided');
    }

    const result = await this.adminBookingService.checkGuest(query);

    if (result.guest) {
      return {
        exists: true,
        guest: {
          guestId: result.guest.guestId,
          email: result.guest.email,
          mobile: result.guest.mobile,
          firstName: result.guest.profile?.firstName || null,
          lastName: result.guest.profile?.lastName || null,
        },
        pastBookings: result.pastBookings ?? [],
        activeBookings: result.activeBookings ?? [],
      };
    }

    return {
      exists: false,
      guest: null,
      pastBookings: [],
      activeBookings: [],
    };
  }

  @Post('guest')
  @ApiOperation({
    summary: 'Create or update guest for admin booking',
    description:
      'If guestId is provided (not null), updates existing guest. If guestId is null/not provided, creates new guest with profile.',
  })
  @ApiBody({
    type: AdminBookingGuestDto,
    description: 'Guest data to create or update',
    examples: {
      example1: {
        summary: 'Create new guest (guestId not provided)',
        value: {
          email: 'john.doe@example.com',
          mobile: '+911234567890',
          firstName: 'John',
          lastName: 'Doe',
        },
      },
      example2: {
        summary: 'Update existing guest (guestId provided)',
        value: {
          guestId: 'g12345',
          email: 'john.doe@example.com',
          mobile: '+911234567890',
          firstName: 'John',
          lastName: 'Doe Updated',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Guest created or updated successfully',
    type: AdminBookingGuestResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation error',
  })
  async createOrUpdateGuest(
    @Body() dto: AdminBookingGuestDto,
    // @Req() req: any, // TODO: Uncomment when createdBy/updatedBy tracking is needed
  ): Promise<AdminBookingGuestResponseDto> {
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // const staffId = req?.user?.userId || req?.user?.sub;
    return await this.adminBookingService.createOrUpdateGuest(dto);
  }

  @Post('create-booking')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create or update booking directly by admin (without cart)',
    description:
      'Creates a new booking or updates an existing booking directly without requiring a cart. This is for admin use only. ' +
      'If bookingId is provided in the request body, updates the existing booking by: ' +
      '(1) Hard deleting ALL existing booking units and their associated guests for that booking ID, ' +
      '(2) Creating new booking units from the provided units array (supports single or multiple units), ' +
      '(3) Creating new booking guests for the new units, and ' +
      '(4) Updating booking pricing information. ' +
      'If bookingId is not provided, creates a new booking. ' +
      'Validates product ID, unit ID, dates, and guest count against existing bookings. ' +
      'Multiple units can be updated in a single request by providing an array of units in the payload. ' +
      'Automatically sends email notifications to both guest and admin upon successful booking creation (not on update). ' +
      'This endpoint bypasses the cart flow and allows direct booking creation/update for administrative purposes.',
  })
  @ApiBody({
    type: AdminUpdateBookingDto,
    description:
      'Booking details including units, dates, pricing, and optional special requests',
    examples: {
      'Create New Booking': {
        summary: 'Create new booking example',
        description:
          'Example of creating a new booking (bookingId not provided)',
        value: {
          guestId: '789',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 2, pet: 1, isLocked: true },
            },
          ],
          subtotal: 1000.0,
          taxAmount: 100.0,
          serviceFee: 50.0,
          discountAmount: 0.0,
          totalAmount: 1150.0,
          currency: 'USD',
          status: 'PENDING',
          pricingBreakdown: {
            items: [
              {
                productId: '101',
                unitId: '456',
                unitPrice: 1000.0,
                quantity: 1,
                itemTotal: 1000.0,
              },
            ],
            subtotal: 1000.0,
            tax: 100.0,
            serviceFee: 50.0,
            discount: 0.0,
            total: 1150.0,
          },
        },
      },
      'Multiple Units Booking': {
        summary: 'Multiple units booking example',
        description: 'Example of booking multiple units (cabins + vehicles)',
        value: {
          guestId: '789',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 12,
              quantity: 1,
              attribute: { adult: 2, child: 2, pet: 2, isLocked: true },
            },
            {
              productId: '102',
              unitId: '457',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
            },
            {
              productId: '201',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 4,
              attribute: { adult: 4, child: 0, pet: 1, isLocked: true },
            },
          ],
          subtotal: 5000.0,
          taxAmount: 500.0,
          serviceFee: 250.0,
          discountAmount: 200.0,
          totalAmount: 5550.0,
          currency: 'USD',
          status: 'BOOKED',
          pricingBreakdown: {
            items: [
              {
                productId: '101',
                unitId: '456',
                unitPrice: 2000.0,
                quantity: 1,
                itemTotal: 2000.0,
              },
              {
                productId: '102',
                unitId: '457',
                unitPrice: 1500.0,
                quantity: 1,
                itemTotal: 1500.0,
              },
              {
                productId: '201',
                unitPrice: 375.0,
                quantity: 4,
                itemTotal: 1500.0,
              },
            ],
            subtotal: 5000.0,
            tax: 500.0,
            serviceFee: 250.0,
            discount: 200.0,
            total: 5550.0,
          },
          specialRequests: 'Please ensure early check-in if possible',
        },
      },
      'Product Only Booking (No Unit)': {
        summary: 'Product booking without specific unit',
        description:
          'Example of booking a product without specific unit (e.g., vehicles, equipment)',
        value: {
          guestId: '789',
          units: [
            {
              productId: '201',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 2,
              attribute: { adult: 2, child: 2, pet: 0, isLocked: true },
            },
          ],
          subtotal: 750.0,
          taxAmount: 75.0,
          serviceFee: 37.5,
          discountAmount: 0.0,
          totalAmount: 862.5,
          currency: 'USD',
          status: 'BOOKED',
          pricingBreakdown: {
            items: [
              {
                productId: '201',
                unitPrice: 375.0,
                quantity: 2,
                itemTotal: 750.0,
              },
            ],
            subtotal: 750.0,
            tax: 75.0,
            serviceFee: 37.5,
            discount: 0.0,
            total: 862.5,
          },
        },
      },
      'Update Existing Booking': {
        summary: 'Update existing booking example',
        description:
          'Example of updating an existing booking (bookingId provided)',
        value: {
          bookingId: '123456789',
          guestId: '789',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 2, pet: 1, isLocked: true },
            },
          ],
          subtotal: 1000.0,
          taxAmount: 100.0,
          serviceFee: 50.0,
          discountAmount: 0.0,
          totalAmount: 1150.0,
          currency: 'USD',
          status: 'PENDING',
          specialRequests:
            'Guest requires wheelchair accessible room. Please arrange for late checkout if possible.',
          pricingBreakdown: {
            items: [
              {
                productId: '101',
                unitId: '456',
                unitPrice: 1000.0,
                quantity: 1,
                itemTotal: 1000.0,
              },
            ],
            subtotal: 1000.0,
            tax: 100.0,
            serviceFee: 50.0,
            discount: 0.0,
            total: 1150.0,
          },
        },
      },
      'Update Existing Booking with Multiple Units': {
        summary: 'Update existing booking with multiple units',
        description:
          'Example of updating an existing booking with multiple units. ' +
          'When bookingId is provided, ALL existing booking units and guests are hard deleted, ' +
          'then new units and guests are created from the payload. ' +
          'This example shows updating a booking to include multiple cabins and vehicles.',
        value: {
          bookingId: '123456789',
          guestId: '789',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 12,
              quantity: 1,
              attribute: { adult: 2, child: 2, pet: 2, isLocked: true },
            },
            {
              productId: '102',
              unitId: '457',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
            },
            {
              productId: '201',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 4,
              attribute: { adult: 4, child: 0, pet: 1, isLocked: true },
            },
          ],
          subtotal: 5000.0,
          taxAmount: 500.0,
          serviceFee: 250.0,
          discountAmount: 200.0,
          totalAmount: 5550.0,
          currency: 'USD',
          status: 'BOOKED',
          specialRequests:
            'Guest requires early check-in and late checkout. Please arrange for extra towels and bedding.',
          pricingBreakdown: {
            items: [
              {
                productId: '101',
                unitId: '456',
                unitPrice: 2000.0,
                quantity: 1,
                itemTotal: 2000.0,
              },
              {
                productId: '102',
                unitId: '457',
                unitPrice: 1500.0,
                quantity: 1,
                itemTotal: 1500.0,
              },
              {
                productId: '201',
                unitPrice: 375.0,
                quantity: 4,
                itemTotal: 1500.0,
              },
            ],
            subtotal: 5000.0,
            tax: 500.0,
            serviceFee: 250.0,
            discount: 200.0,
            total: 5550.0,
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description:
      'Booking created successfully with booking_pricing record. Email notifications sent to guest and admin.',
    schema: {
      type: 'object',
      example: {
        bookingId: '123456789',
        bookingCode: 'A1B2C3',
        guestId: '789',
        cartId: null,
        status: 'PENDING',
        checkInDate: '2025-12-07',
        checkOutDate: '2025-12-10',
        totalAmount: 1150.0,
        totalGuests: 4,
        specialRequests: null,
        invoiceUrl:
          'https://your-bucket.s3.amazonaws.com/invoices/dev/INV-20260320-A1B2C3.pdf',
        isActive: true,
        createdAt: '2025-11-01T10:30:00Z',
        updatedAt: '2025-11-01T10:30:00Z',
        createdBy: 'admin',
        updatedBy: 'admin',
      },
      properties: {
        bookingId: {
          type: 'string',
          description: 'Unique booking identifier',
          example: '123456789',
        },
        bookingCode: {
          type: 'string',
          description: '6-character alphanumeric booking code',
          example: 'A1B2C3',
        },
        guestId: {
          type: 'string',
          description: 'Guest ID who made the booking',
          example: '789',
        },
        cartId: {
          type: 'string',
          nullable: true,
          description: 'Cart ID (null for admin bookings)',
          example: null,
        },
        status: {
          type: 'string',
          enum: ['PENDING', 'BOOKED', 'CHECKIN', 'CHECKOUT', 'CANCELLED'],
          description: 'Booking status',
          example: 'PENDING',
        },
        checkInDate: {
          type: 'string',
          format: 'date',
          nullable: true,
          description: 'Check-in date',
          example: '2025-12-07',
        },
        checkOutDate: {
          type: 'string',
          format: 'date',
          nullable: true,
          description: 'Check-out date',
          example: '2025-12-10',
        },
        totalAmount: {
          type: 'number',
          description: 'Total booking amount',
          example: 1150.0,
        },
        totalGuests: {
          type: 'number',
          description: 'Total number of guests',
          example: 4,
        },
        specialRequests: {
          type: 'string',
          nullable: true,
          description: 'Special requests or notes',
          example: null,
        },
        invoiceUrl: {
          type: 'string',
          nullable: true,
          description: 'Invoice PDF URL stored on S3',
          example:
            'https://your-bucket.s3.amazonaws.com/invoices/dev/INV-20260320-A1B2C3.pdf',
        },
        isActive: {
          type: 'boolean',
          description: 'Whether the booking is active',
          example: true,
        },
        createdAt: {
          type: 'string',
          format: 'date-time',
          description: 'Booking creation timestamp',
          example: '2025-11-01T10:30:00Z',
        },
        updatedAt: {
          type: 'string',
          format: 'date-time',
          description: 'Booking last update timestamp',
          example: '2025-11-01T10:30:00Z',
        },
        createdBy: {
          type: 'string',
          nullable: true,
          description: 'User who created the booking',
          example: 'admin',
        },
        updatedBy: {
          type: 'string',
          nullable: true,
          description: 'User who last updated the booking',
          example: 'admin',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      examples: {
        'Guest Not Found': {
          value: {
            statusCode: 400,
            message:
              'Guest with ID 789 not found. Please ensure the guest exists before creating a booking.',
            error: 'Bad Request',
          },
        },
        'Invalid Product ID': {
          value: {
            statusCode: 400,
            message:
              'Unit 1: Invalid product ID "abc". Product ID must be a valid number.',
            error: 'Bad Request',
          },
        },
        'Product Not Found': {
          value: {
            statusCode: 400,
            message:
              'Unit 1: Product with ID 999 does not exist in the database.',
            error: 'Bad Request',
          },
        },
        'Date Already Booked': {
          value: {
            statusCode: 400,
            message:
              'Unit 1 (Product ID: 101, Unit ID: 456): The selected dates (2025-12-07 to 2025-12-10) are already booked. Please choose different dates or a different unit.',
            error: 'Bad Request',
          },
        },
        'Invalid Date Range': {
          value: {
            statusCode: 400,
            message:
              'Unit 1: End date must be after start date. Start date: 2025-12-10, End date: 2025-12-07',
            error: 'Bad Request',
          },
        },
        'Past Date': {
          value: {
            statusCode: 400,
            message:
              'Unit 1: Start date cannot be in the past. Please select today or a future date.',
            error: 'Bad Request',
          },
        },
        'Guest Not Active': {
          value: {
            statusCode: 400,
            message:
              'Guest with ID 789 is not active and cannot have bookings created.',
            error: 'Bad Request',
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description:
      'Conflict - Unit already booked for selected date range in pending/payment/confirmed booking',
    schema: {
      example: {
        statusCode: 409,
        message: 'Unit already booked for selected date range',
        error: 'Conflict',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing authentication token',
    schema: {
      type: 'object',
      example: {
        statusCode: 401,
        message: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - Booking creation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 500,
        message: 'Internal server error',
        error: 'Failed to create booking details: Database connection error',
      },
    },
  })
  async createOrUpdateBooking(
    @Body() dto: AdminUpdateBookingDto,
    // @Req() req: any, // TODO: Uncomment when createdBy/updatedBy tracking is needed
  ): Promise<Booking> {
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // const staffId = req?.user?.userId || req?.user?.sub;
    const staffId = undefined; // TODO: Get from JWT token when auth is enabled

    return await this.adminBookingService.createOrUpdateBooking(dto, staffId);
  }

  @Post('generate-lock-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generate 6-digit lock codes for a booking (admin)',
    description:
      'Generates a new unique 6-digit lock code for each active unit of the booking. Use from admin panel to create lock codes. Booking must be CONFIRMED or CHECKED_IN with at least one successful payment.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['bookingCode'],
      properties: {
        bookingCode: {
          type: 'string',
          example: 'A1B2C3',
          description: 'Booking code (6-character)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Lock codes generated',
    schema: {
      example: {
        status: 'success',
        booking_code: 'A1B2C3',
        units: [
          { booking_unit_id: '101', lock_code: '123456' },
          { booking_unit_id: '102', lock_code: '987654' },
        ],
      },
    },
  })
  async generateLockCode(@Body() body: { bookingCode: string }): Promise<{
    status: string;
    booking_code: string;
    units: { booking_unit_id: string; lock_code: string }[];
  }> {
    const result = await this.adminBookingService.generateLockCodeForBooking(
      body.bookingCode,
    );
    return {
      status: 'success',
      booking_code: result.bookingCode,
      units: result.units.map((u) => ({
        booking_unit_id: u.bookingUnitId,
        lock_code: u.lockCode,
      })),
    };
  }

  @Put('lock-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set or edit lock code for a booking (admin)',
    description:
      'Validates booking code and lock code (exactly 6 digits, unique across other bookings), then updates lock code for all active units of that booking.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['bookingCode', 'lockCode'],
      properties: {
        bookingCode: {
          type: 'string',
          example: 'A1B2C3',
          description: 'Booking code (6-character)',
        },
        lockCode: {
          type: 'string',
          example: '123456',
          description: 'Exactly 6 digits',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Lock code updated for all active units of the booking',
    schema: {
      example: {
        booking_code: 'A1B2C3',
        lock_code: '123456',
        units: [{ booking_unit_id: '101' }, { booking_unit_id: '102' }],
      },
    },
  })
  @ApiResponse({
    status: 400,
    description:
      'Invalid booking code, or lock code (must be 6 digits), or lock code already in use by another booking',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found',
  })
  async setLockCode(
    @Body() body: { bookingCode: string; lockCode: string },
  ): Promise<{
    booking_code: string;
    lock_code: string;
    units: { booking_unit_id: string }[];
  }> {
    const result = await this.adminBookingService.setLockCodeByBookingCode(
      body.bookingCode,
      body.lockCode,
    );
    return {
      booking_code: result.bookingCode,
      lock_code: result.lockCode,
      units: result.units.map((u) => ({ booking_unit_id: u.bookingUnitId })),
    };
  }

  @Post('units/generate-lock-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set lock code for a booking unit (admin)',
    description:
      'Validates booking code and lock code (exactly 6 digits, unique across other bookings), then updates lock code for the given unit.',
  })
  async generateLockCodeForUnit(@Body() body: GenerateBookingUnitLockCodeDto) {
    return await this.adminBookingService.generateLockCodeByBookingUnitId(
      body.bookingUnitId,
    );
  }

  @Put('units/lock-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set lock code for a booking unit (admin)',
    description:
      'Validates booking code and lock code (exactly 6 digits, unique across other bookings), then updates lock code for the given unit.',
  })
  async setLockCodeForUnit(@Body() body: UpdateBookingUnitLockCodeDto) {
    return await this.adminBookingService.setLockCodeByBookingUnitId(
      body.bookingUnitId,
      body.lockCode,
    );
  }

  @Post('cancel-booking')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel a booking by admin',
    description:
      'Cancels an existing booking by setting its status to CANCELLED. ' +
      'The booking must be active and not already cancelled. ' +
      'An optional cancellation reason can be provided.',
  })
  @ApiBody({
    type: CancelBookingDto,
    description: 'Booking cancellation details',
    examples: {
      'Cancel with Reason': {
        summary: 'Cancel booking with reason',
        description:
          'Example of cancelling a booking with a cancellation reason',
        value: {
          bookingId: '123456789',
          cancellationReason:
            'Guest requested cancellation due to change in travel plans',
        },
      },
      'Cancel without Reason': {
        summary: 'Cancel booking without reason',
        description:
          'Example of cancelling a booking without providing a reason',
        value: {
          bookingId: '123456789',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Booking cancelled successfully',
    schema: {
      type: 'object',
      example: {
        bookingId: '123456789',
        bookingCode: 'A1B2C3',
        guestId: '789',
        cartId: null,
        status: 'CANCELLED',
        checkInDate: '2025-12-07',
        checkOutDate: '2025-12-10',
        totalAmount: 1150.0,
        totalGuests: 4,
        specialRequests: null,
        cancellationReason:
          'Guest requested cancellation due to change in travel plans',
        isActive: true,
        createdAt: '2025-11-01T10:30:00Z',
        updatedAt: '2025-11-15T14:20:00Z',
        createdBy: 'admin',
        updatedBy: 'admin',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      examples: {
        'Booking Already Cancelled': {
          value: {
            statusCode: 400,
            message: 'Booking with ID 123456789 is already cancelled.',
            error: 'Bad Request',
          },
        },
        'Booking Not Active': {
          value: {
            statusCode: 400,
            message:
              'Booking with ID 123456789 is not active and cannot be cancelled.',
            error: 'Bad Request',
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing authentication token',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found',
    schema: {
      type: 'object',
      example: {
        statusCode: 404,
        message: 'Booking with ID 123456789 not found.',
        error: 'Not Found',
      },
    },
  })
  async cancelBooking(
    @Body() dto: CancelBookingDto,
    // @Req() req: any, // TODO: Uncomment when createdBy/updatedBy tracking is needed
  ): Promise<Booking> {
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // const staffId = req?.user?.userId || req?.user?.sub;
    const staffId = undefined; // TODO: Get from JWT token when auth is enabled

    return await this.adminBookingService.cancelBooking(dto, staffId);
  }

  @Post('update-booking-status')
  @ApiOperation({
    summary: 'Create booking history record',
    description: 'Creates a new booking history record',
  })
  async updateBookingStatus(@Body() dto: UpdateBookingStatusDto) {
    return await this.adminBookingService.updateBookingStatus(dto);
  }

  @Post('send-booking-details')
  @ApiOperation({
    summary: 'Send booking details to customer',
    description: 'Sends booking details to customer',
  })
  async sendBookingDetails(@Body() dto: SendBookingDetailsDto) {
    return await this.adminBookingService.sendBookingDetails(dto);
  }

  @Post('invoice-test/:bookingCode')
  @ApiOperation({
    summary: 'Download test invoice PDF by booking code',
    description:
      'Generates invoice on-the-fly for testing and streams it directly. Does not store invoice in S3.',
  })
  @ApiResponse({
    status: 200,
    description: 'Test invoice PDF stream (no S3 storage)',
  })
  async generateInvoiceTest(
    @Param('bookingCode') bookingCode: string,
    @Res() res: Response,
  ): Promise<void> {
    const result =
      await this.adminBookingService.generateBookingInvoiceTempByCode(
        bookingCode,
      );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }

  @Post('invoice-materialize/:bookingCode')
  @ApiOperation({
    summary: 'Generate invoice, store on private S3, return PDF',
    description:
      'Builds the invoice PDF, uploads it to the private invoices/ prefix in S3 (same layout as admin booking flow), and streams the PDF in the response. Intended for post-payment so GET /invoice/:bookingCode can serve from S3.',
  })
  @ApiResponse({
    status: 200,
    description: 'PDF stream; object also stored in S3',
  })
  async materializeInvoice(
    @Param('bookingCode') bookingCode: string,
    @Res() res: Response,
  ): Promise<void> {
    const result =
      await this.adminBookingService.generateStoreAndReturnBookingInvoiceByCode(
        bookingCode,
      );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }

  @Get('invoice-temp/:bookingCode')
  @ApiOperation({
    summary: 'Generate and download invoice PDF by booking code',
    description:
      'Builds invoice INV-{bookingCode}, upserts private S3 (invoices/{env}/INV-{bookingCode}.pdf), and streams the PDF.',
  })
  @ApiQuery({
    name: 'paymentUrl',
    required: false,
    description:
      'Stripe checkout URL to embed in the invoice. When set, avoids creating a second session (which would expire the link used in the confirmation email).',
  })
  @ApiResponse({
    status: 200,
    description: 'Temporary invoice PDF stream',
  })
  async downloadTempInvoice(
    @Param('bookingCode') bookingCode: string,
    @Query('paymentUrl') paymentUrl: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const result =
      await this.adminBookingService.generateBookingInvoiceTempByCode(
        bookingCode,
        paymentUrl,
      );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }

  @Get('invoice/:bookingCode')
  @ApiOperation({
    summary: 'Download booking invoice PDF',
    description:
      'Streams canonical invoice from private S3 (invoices/{env}/INV-{bookingCode}.pdf), with legacy dated-key fallback.',
  })
  async downloadInvoice(
    @Param('bookingCode') bookingCode: string,
    @Res() res: Response,
  ): Promise<void> {
    const result =
      await this.adminBookingService.downloadBookingInvoiceByCode(bookingCode);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }

  @Get('list')
  async getActiveBookingList() {
    return this.adminBookingService.getActiveBookingsList();
  }

  @Get('guest/:guestId/bookings')
  @ApiOperation({
    summary: 'Get all booking summaries for a guest (admin)',
    description:
      'Returns guest profile (dob, status, address), spend & credits, booking requests, and active/upcoming/past booking summaries. ' +
      'Active = current stay window; upcoming = check-in after today; past = check-out before today. ' +
      'Optional filter/page/limit query params match GET /booking/my-bookings.',
  })
  @ApiParam({
    name: 'guestId',
    description: 'Guest ID from auth.guests',
    example: 'g12345',
  })
  @ApiQuery({
    name: 'filter',
    required: false,
    enum: UserBookingFilter,
    description:
      'Optional filter: all (default), past, active, or upcoming — returns only the requested bucket',
    example: 'all',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number when filter is past, active, or upcoming',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Records per page when filter is past, active, or upcoming',
    example: 20,
  })
  @ApiOkResponse({
    description:
      'Guest profile, spend & credits, booking requests, and bookings grouped as active / upcoming / past',
    type: AdminGuestBookingsSummaryResponseDto,
    schema: {
      example: ADMIN_GUEST_BOOKINGS_SUMMARY_EXAMPLE,
    },
  })
  @ApiBadRequestResponse({
    description: 'Missing or invalid guestId',
    schema: {
      example: {
        statusCode: 400,
        message: 'guestId is required',
        error: 'Bad Request',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Guest not found',
    schema: {
      example: {
        statusCode: 404,
        message: 'Guest with ID 2 was not found',
        error: 'Not Found',
      },
    },
  })
  async getGuestBookingsSummary(
    @Param('guestId') guestId: string,
    @Query('filter') filter?: UserBookingListFilterDto['filter'],
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const filters: UserBookingListFilterDto = {};
    if (filter) {
      filters.filter = filter;
    }
    if (page != null && page !== '') {
      const parsedPage = Number(page);
      if (!Number.isNaN(parsedPage) && parsedPage > 0) {
        filters.page = parsedPage;
      }
    }
    if (limit != null && limit !== '') {
      const parsedLimit = Number(limit);
      if (!Number.isNaN(parsedLimit) && parsedLimit > 0) {
        filters.limit = parsedLimit;
      }
    }
    return this.adminBookingService.getGuestBookingsSummary(guestId, filters);
  }

  @Get(':bookingId/booking-guests')
  async getBookingGuestsList(@Param('bookingId') bookingId: string) {
    return this.adminBookingService.getBookingGuestsList(bookingId);
  }

  @Get('invoice-by-booking-id/:bookingId')
  @ApiOperation({
    summary: 'Download booking invoice PDF by booking ID',
    description:
      'Same as GET invoice/:bookingCode but accepts numeric booking ID. Resolves booking, then streams the newest matching invoice PDF from private S3.',
  })
  @ApiParam({
    name: 'bookingId',
    description: 'Booking primary key (bigint as string)',
    example: '123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'PDF stream',
  })
  async downloadInvoiceByBookingId(
    @Param('bookingId') bookingId: string,
    @Res() res: Response,
  ): Promise<void> {
    const result =
      await this.adminBookingService.downloadBookingInvoice(bookingId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.buffer);
  }

  @Post('admin-hold')
  @ApiOperation({
    summary: 'Use for creating admin hold bookings',
  })
  async createAdminHoldBooking(@Body() dto: CreateAdminHoldBookingDto) {
    return this.adminBookingService.createAdminHoldBooking(dto);
  }

  @Put('admin-hold/:adminHoldBookingId')
  @ApiOperation({
    summary: 'Use for updating admin hold bookings',
  })
  async updateAdminHoldBooking(
    @Param('adminHoldBookingId') adminHoldBookingId: string,
    @Body() dto: UpdateAdminHoldBookingDto,
  ) {
    return this.adminBookingService.updateAdminHoldBooking(
      adminHoldBookingId,
      dto,
    );
  }

  @Delete('admin-hold/:adminHoldBookingId')
  @ApiOperation({
    summary: 'Use for deleting/cancelling admin hold bookings',
  })
  async deleteAdminHoldBooking(
    @Param('adminHoldBookingId') adminHoldBookingId: string,
    @Body() dto: DeleteAdminHoldBookingDto,
  ) {
    return this.adminBookingService.deleteAdminHoldBooking(
      adminHoldBookingId,
      dto,
    );
  }

  @Get('history/:bookingId')
  @ApiOperation({
    summary: 'Use for fetching booking history by booking id',
  })
  async fetchBookingHistoryById(
    @Param('bookingId') bookingId: string,
    @Query() dto: FindBookingHistoryDto,
  ) {
    return this.adminBookingService.fetchBookingHistoryById(bookingId, dto);
  }

  @Get('history/code/:bookingCode')
  @ApiOperation({
    summary: 'Use for fetching booking history by booking code',
  })
  async fetchBookingHistoryByCode(
    @Param('bookingCode') bookingCode: string,
    @Query() dto: FindBookingHistoryDto,
  ) {
    return this.adminBookingService.fetchBookingHistoryByCode(bookingCode, dto);
  }
}
