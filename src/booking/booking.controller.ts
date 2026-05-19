import { BookingService } from '@/booking/booking.service';
import { AdminBookingService } from './admin-booking/admin-booking.service';
import {
  Booking,
  BookingDetailDto,
  BookingListFilterDto,
  CreateBookingDto,
  PaymentResponseDto,
  ProcessPaymentDto,
  UserBookingFilter,
  UserBookingListDto,
  UserBookingListFilterDto,
  UserBookingSummaryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import type { Request, Response } from 'express';

/** DTO for request body that only needs booking code (e.g. generate-lock-code). */
class BookingLockCodeDto {
  @ApiProperty({
    example: 'BK123456',
    description: 'Booking code',
  })
  @IsString()
  @IsNotEmpty()
  bookingCode: string;
}

/** Query for GET booking-requests by guest (guestId, page, limit). */
class GuestSpecialRequestsQueryDto {
  @ApiProperty({ example: '26', description: 'Guest ID (logged-in user)' })
  @IsString()
  @IsNotEmpty()
  guestId: string;

  @ApiProperty({ required: false, default: 1, minimum: 1 })
  page?: number = 1;

  @ApiProperty({ required: false, default: 100, minimum: 1, maximum: 100 })
  limit?: number = 100;
}

@ApiTags('Booking')
@Controller('/booking')
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly adminBookingService: AdminBookingService,
    private readonly logger: WinstonLogger,
  ) {}

  /**
   * Guest ID from JWT user, x-aoap-sub / x-guest-id headers, or Bearer token payload.
   * Returns undefined when the caller is anonymous (no login / no guest headers).
   */
  private tryResolveGuestIdFromRequest(
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): string | undefined {
    const guestIdFromUser = (req.user?.sub ?? req.user?.userId)?.toString();
    const rawGuestIdHeader =
      req.headers['x-aoap-sub'] ??
      req.headers['x-guest-id'] ??
      req.headers['x-guestid'];
    const guestIdFromHeader = Array.isArray(rawGuestIdHeader)
      ? rawGuestIdHeader[0]
      : rawGuestIdHeader;
    let guestId = guestIdFromUser ?? guestIdFromHeader?.toString();

    if (!guestId) {
      const authHeader = req.headers['authorization'];
      const bearerToken =
        (Array.isArray(authHeader) ? authHeader[0] : authHeader) ?? '';
      if (bearerToken.startsWith('Bearer ')) {
        const token = bearerToken.slice(7);
        try {
          const payloadPart = token.split('.')[1];
          if (payloadPart) {
            const decodedPayload = Buffer.from(payloadPart, 'base64').toString(
              'utf-8',
            );
            const payload = JSON.parse(decodedPayload) as {
              sub?: string | number;
              userId?: string | number;
              guestId?: string | number;
            };
            guestId =
              payload.guestId?.toString() ??
              payload.sub?.toString() ??
              payload.userId?.toString();
          }
        } catch (e) {
          this.logger.error(
            'Failed to decode JWT for guestId',
            e instanceof Error ? e.stack : undefined,
            'BookingController',
          );
        }
      }
    }

    return guestId;
  }

  /** Same as tryResolveGuestIdFromRequest but requires a logged-in guest. */
  private resolveGuestIdFromRequest(
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): string {
    const guestId = this.tryResolveGuestIdFromRequest(req);
    if (!guestId) {
      this.logger.error(
        'Authenticated user or guestId not found on request',
        new Error('User missing').stack,
        'BookingController',
        { headers: req.headers },
      );
      throw new UnauthorizedException('User not authenticated');
    }
    return guestId;
  }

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
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Records per page (default: 20, max: 100)',
    example: 20,
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    description:
      'Filter by booking status (e.g., PENDING, CONFIRMED, CHECKED_IN)',
    example: 'PENDING',
    enum: [
      'PENDING',
      'CONFIRMED',
      'PARTIALLY_PAID',
      'CHECKED_IN',
      'CHECKED_OUT',
      'CANCELLED',
    ],
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    description: 'Filter by check-in date from (ISO date format)',
    example: '2025-11-01',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: String,
    description: 'Filter by check-in date to (ISO date format)',
    example: '2025-11-30',
  })
  @ApiQuery({
    name: 'today',
    required: false,
    type: Boolean,
    description: 'Filter bookings arriving today',
    example: false,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    description: 'Sort by field (default: bookingId)',
    example: 'bookingId',
    enum: [
      'bookingId',
      'checkInDate',
      'checkOutDate',
      'totalAmount',
      'status',
      'createdAt',
    ],
  })
  @ApiQuery({
    name: 'order',
    required: false,
    enum: ['ASC', 'DESC'],
    description: 'Sort order (default: DESC)',
    example: 'DESC',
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
            totalGuests: 4,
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

  @Get('public-details/:bookingCode')
  @ApiOperation({
    summary: 'Get booking details by booking code (public)',
    description:
      'Returns booking details and basic guest info for the given booking code. This endpoint does not require authentication and is intended for trusted integrations (for example, links in emails).',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking detail found for the provided booking code',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found for the provided booking code',
  })
  async getPublicBookingDetailByCode(
    @Param('bookingCode') bookingCode: string,
  ) {
    return this.adminBookingService.getPublicBookingDetailByCode(bookingCode);
  }

  @Get('my-bookings')
  @ApiOperation({
    summary: 'Get my all bookings (with filter)',
    description:
      'Returns bookings for the authenticated user. Use filter: past (checkOut < today), active (current date within stay), upcoming (checkIn > today), or all (default). Optional pagination with page and limit.',
  })
  @ApiQuery({
    name: 'filter',
    required: false,
    enum: UserBookingFilter,
    description:
      'Filter by booking period: past = before current date, active = current date within stay, upcoming = from current date onward, all = return all three',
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
  @ApiResponse({
    status: 200,
    description: 'Bookings list categorized by active and past',
    schema: {
      example: {
        active: [
          {
            bookingId: 123456789,
            status: 'CONFIRMED',
            checkInDate: '2025-11-07T00:00:00Z',
            checkOutDate: '2025-11-10T00:00:00Z',
            totalGuests: 16,
            nights: 3,
            days: 4,
            isBalancePaid: true,
            financials: {
              subtotal: 15364.0,
              taxAmount: 0.0,
              serviceFee: 0.0,
              discountAmount: 32.0,
              loyaltyPoints: 32.0,
              totalAmount: 15332.0,
              paidAmount: 15332.0,
              balanceDue: 0.0,
              currency: 'USD',
            },
            rewardPointsEarned: 1536,
            items: [
              {
                title: 'Trackside Bunk House',
                imageUrl: 'https://example.com/images/bunkhouse.jpg',
                guestsCount: 12,
                nights: 3,
                days: 4,
                checkIn: 'Fri Nov 07 2025',
                checkOut: 'Tue Nov 10 2025',
                adultsCount: 12,
                childrenCount: 0,
                price: '6669.00',
                quantity: 1,
              },
              {
                title: 'Blue Duplex D Cabins',
                imageUrl: 'https://example.com/images/duplex.jpg',
                guestsCount: 4,
                nights: 3,
                days: 4,
                checkIn: 'Fri Nov 07 2025',
                checkOut: 'Tue Nov 10 2025',
                adultsCount: 4,
                childrenCount: 0,
                price: '6669.00',
                quantity: 1,
              },
              {
                title: 'Polaris RZR 4-Seater',
                imageUrl: 'https://example.com/images/rzr.jpg',
                guestsCount: 4,
                nights: 3,
                days: 4,
                checkIn: 'Fri Nov 07 2025',
                checkOut: 'Tue Nov 10 2025',
                adultsCount: 4,
                childrenCount: 0,
                price: '1199.75',
                quantity: 4,
              },
            ],
          },
        ],
        past: [
          {
            bookingId: 987654321,
            status: 'COMPLETED',
            checkInDate: '2025-10-01T00:00:00Z',
            checkOutDate: '2025-10-05T00:00:00Z',
            totalGuests: 4,
            nights: 4,
            days: 5,
            isBalancePaid: true,
            financials: {
              subtotal: 3200.0,
              taxAmount: 0.0,
              serviceFee: 0.0,
              discountAmount: 0.0,
              loyaltyPoints: 0.0,
              totalAmount: 3200.0,
              paidAmount: 3200.0,
              balanceDue: 0.0,
              currency: 'USD',
            },
            rewardPointsEarned: 320,
            items: [
              {
                title: 'Wet Cabin',
                imageUrl: 'https://example.com/images/wetcabin.jpg',
                guestsCount: 4,
                nights: 4,
                days: 5,
                checkIn: 'Wed Oct 01 2025',
                checkOut: 'Sun Oct 05 2025',
                adultsCount: 4,
                childrenCount: 0,
                price: '800.00',
                quantity: 1,
              },
            ],
          },
        ],
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getMyBookings(
    @Req()
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
    @Query('filter') filter?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    this.logger.log('getMyBookings called', 'BookingController', {
      user: req.user,
      headers: req.headers,
    });

    const guestId = this.resolveGuestIdFromRequest(req);

    const validFilter =
      filter &&
      Object.values(UserBookingFilter).includes(filter as UserBookingFilter)
        ? (filter as UserBookingFilter)
        : UserBookingFilter.ALL;

    const filters: UserBookingListFilterDto | undefined =
      filter || page != null || limit != null
        ? {
            filter: validFilter,
            page: page != null ? Number(page) : undefined,
            limit: limit != null ? Number(limit) : undefined,
          }
        : undefined;

    return this.bookingService.getUserBookings(guestId as string, filters);
  }

  @Get('my-active-upcoming-booking-codes')
  @ApiOperation({
    summary: 'Present guest: active and upcoming booking code list',
    description:
      'Resolves guest from the same auth as GET /booking/my-bookings (JWT / x-aoap-sub / x-guest-id). Returns guestId plus active and upcoming booking codes.',
  })
  @ApiResponse({
    status: 200,
    description: 'guestId + active/upcoming booking codes',
    schema: {
      example: {
        guestId: '26',
        active: [
          {
            bookingId: 1,
            bookingCode: 'A1B2C3',
            status: 'CHECKED_IN',
            checkInDate: '2026-03-10',
            checkOutDate: '2026-03-20',
          },
        ],
        upcoming: [
          {
            bookingId: 2,
            bookingCode: 'X9Y8Z7',
            status: 'CONFIRMED',
            checkInDate: '2026-04-01',
            checkOutDate: '2026-04-05',
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 401, description: 'User not authenticated' })
  async getMyActiveUpcomingBookingCodes(
    @Req()
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ) {
    const guestId = this.resolveGuestIdFromRequest(req);
    return this.bookingService.getActiveUpcomingBookingCodesForGuest(guestId);
  }

  @Get('guest/:guestId/active-upcoming-booking-codes')
  @ApiOperation({
    summary: 'Guest ID: active and upcoming booking code list',
    description:
      'Same payload as GET /api/booking/my-active-upcoming-booking-codes but for an explicit guestId in the path (e.g. when the client already knows the guest id).',
  })
  @ApiParam({ name: 'guestId', description: 'Guest ID', example: '26' })
  @ApiResponse({
    status: 200,
    description: 'guestId + active/upcoming codes',
    schema: {
      example: {
        guestId: '26',
        active: [
          {
            bookingId: 1,
            bookingCode: 'A1B2C3',
            status: 'CHECKED_IN',
            checkInDate: '2026-03-10',
            checkOutDate: '2026-03-20',
          },
        ],
        upcoming: [
          {
            bookingId: 2,
            bookingCode: 'X9Y8Z7',
            status: 'CONFIRMED',
            checkInDate: '2026-04-01',
            checkOutDate: '2026-04-05',
          },
        ],
      },
    },
  })
  async getActiveUpcomingBookingCodesByGuestId(
    @Param('guestId') guestId: string,
  ) {
    return this.bookingService.getActiveUpcomingBookingCodesForGuest(guestId);
  }

  @Get('guest/:guestId/active-upcoming-bookings')
  @ApiOperation({
    summary: 'Get active and upcoming bookings by guest ID',
    description:
      'Returns list of active (current stay) and upcoming (future check-in) bookings for the given guest. Each booking includes bookingCode.',
  })
  @ApiParam({
    name: 'guestId',
    description: 'Guest ID',
    example: '123',
  })
  @ApiResponse({
    status: 200,
    description: 'Active and upcoming bookings with booking code',
    schema: {
      example: {
        active: [
          {
            bookingId: 1,
            bookingCode: 'BK1234',
            status: 'CONFIRMED',
            checkInDate: '2026-01-24',
            checkOutDate: '2026-01-27',
            totalGuests: 4,
            nights: 3,
            isBalancePaid: true,
            financials: {},
            items: [],
          },
        ],
        upcoming: [
          {
            bookingId: 2,
            bookingCode: 'BK5678',
            status: 'CONFIRMED',
            checkInDate: '2026-02-01',
            checkOutDate: '2026-02-04',
            totalGuests: 2,
            nights: 3,
            isBalancePaid: false,
            financials: {},
            items: [],
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Guest not found or no bookings' })
  async getActiveAndUpcomingBookingsByGuestId(
    @Param('guestId') guestId: string,
  ): Promise<{
    active: UserBookingSummaryDto[];
    upcoming: UserBookingSummaryDto[];
  }> {
    const result = await this.bookingService.getUserBookings(guestId, {
      filter: 'all',
    });
    return {
      active: result.active ?? [],
      upcoming: result.upcoming ?? [],
    };
  }

  @Post('add-booking')
  @ApiOperation({
    summary: 'Create a new booking',
    description:
      'Creates a new booking with validation to prevent double-booking. Validates product ID, unit ID, dates, and guest count against existing bookings.',
  })
  @ApiBody({
    type: CreateBookingDto,
    description:
      'Booking details including units, dates, and guest information',
    examples: {
      'Single Unit Booking': {
        summary: 'Single unit booking example',
        description: 'Example of booking a single cabin unit',
        value: {
          guestId: '789',
          cartId: '123',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 2, pet: 1, isLocked: false },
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
      'Booking with BOOKED Status': {
        summary: 'Booking with BOOKED status',
        description: 'Example of creating a booking with BOOKED status',
        value: {
          guestId: '789',
          cartId: '123',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 2, child: 2, pet: 0, isLocked: false },
            },
          ],
          subtotal: 1000.0,
          taxAmount: 100.0,
          serviceFee: 50.0,
          discountAmount: 0.0,
          totalAmount: 1150.0,
          currency: 'USD',
          status: 'BOOKED',
        },
      },
      'Multiple Units Booking': {
        summary: 'Multiple units booking example',
        description: 'Example of booking multiple units (cabins + vehicles)',
        value: {
          guestId: '789',
          cartId: '123',
          units: [
            {
              productId: '101',
              unitId: '456',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 12,
              quantity: 1,
              attribute: { adult: 2, child: 2, pet: 2, isLocked: false },
            },
            {
              productId: '102',
              unitId: '457',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 1,
              attribute: { adult: 1, child: 1, pet: 0, isLocked: false },
            },
            {
              productId: '201',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 4,
              attribute: { adult: 4, child: 0, pet: 1, isLocked: false },
            },
          ],
          subtotal: 5000.0,
          taxAmount: 500.0,
          serviceFee: 250.0,
          discountAmount: 200.0,
          totalAmount: 5550.0,
          currency: 'USD',
          status: 'PENDING',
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
      'Product Only Booking': {
        summary: 'Product booking without unit',
        description:
          'Example of booking a product without specific unit (e.g., vehicles)',
        value: {
          guestId: '789',
          cartId: '123',
          units: [
            {
              productId: '201',
              startDate: '2025-12-07',
              endDate: '2025-12-10',
              guestsCount: 4,
              quantity: 2,
              attribute: { adult: 2, child: 2, pet: 0, isLocked: false },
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
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Booking created successfully with booking_pricing record',
    schema: {
      example: {
        bookingId: '123456789',
        bookingCode: 'A1B2C3',
        guestId: '789',
        cartId: '123',
        status: 'PENDING',
        checkInDate: '2025-12-07',
        checkOutDate: '2025-12-10',
        totalAmount: 1150.0,
        totalGuests: 4,
        isActive: true,
        createdAt: '2025-11-01T10:30:00Z',
        updatedAt: '2025-11-01T10:30:00Z',
        units: [
          {
            bookingUnitId: '987654321',
            bookingId: '123456789',
            productId: '101',
            unitId: '456',
            startDate: '2025-12-07',
            endDate: '2025-12-10',
            guestsCount: 4,
            quantity: 1,
            isActive: true,
          },
        ],
        pricing: {
          bookingPricingId: '301',
          bookingId: '123456789',
          subtotal: 1000.0,
          taxAmount: 100.0,
          serviceFee: 50.0,
          discountAmount: 0.0,
          totalAmount: 1150.0,
          currency: 'USD',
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
          createdAt: '2025-11-01T10:30:00Z',
          updatedAt: '2025-11-01T10:30:00Z',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description:
      'Bad request - Validation failed. Possible errors: cart ID missing (MANDATORY), dates already booked, invalid dates (start date in past, end date before start date), guest ID mismatch with cart (MANDATORY), cart not found or inactive, cart does not have guestId (MANDATORY).',
    schema: {
      examples: {
        'Cart ID Missing': {
          value: {
            statusCode: 400,
            message:
              'Cart ID is required. Booking must be created from a cart.',
            error: 'Bad Request',
          },
        },
        'Guest ID Not Found in Cart': {
          value: {
            statusCode: 400,
            message:
              'Guest ID 789 not found in cart guest information for cart 123. The booking guest ID must match a cart_guest_info_id in the cart_guest_info table for this cart.',
            error: 'Bad Request',
          },
        },
        'Cart Not Found': {
          value: {
            statusCode: 400,
            message: 'Cart with ID 123 not found or is not active',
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
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createBooking(
    @Body() dto: CreateBookingDto,
    @Req()
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): Promise<Booking> {
    const guestId = (req.user?.sub ?? req.user?.userId)?.toString();

    if (!guestId) {
      this.logger.error(
        'Authenticated user not found on request',
        new Error('User missing').stack,
        'BookingController',
        { headers: req.headers },
      );
      throw new UnauthorizedException('User not authenticated');
    }

    // //Override guestId from JWT if not provided in DTO
    if (!dto.guestId) {
      dto.guestId = guestId;
    }

    return this.bookingService.createBooking(dto, guestId);
  }

  @Post('payment/process')
  @ApiOperation({
    summary: 'Process payment for a booking',
    description:
      'Process payment for a booking. Amount is required in payload (currency defaults to USD). ' +
      'paymentMethod, status, and transactionId come from payment gateway webhook callback. ' +
      'Each payment attempt creates a new payment entry (retries create new entries). ' +
      'If payment fails, status will be set to FAILED. Supports loyalty points and promo codes.',
  })
  @ApiBody({
    type: ProcessPaymentDto,
    description:
      'Payment details including booking code, amount, payment option, and discounts. ' +
      'paymentMethod, status, and transactionId are optional and will be set by payment gateway webhook.',
    examples: {
      'Payment with Amount': {
        summary: 'Process payment with amount',
        description:
          'Process payment with amount. paymentMethod, status, and transactionId will be set by payment gateway webhook.',
        value: {
          bookingCode: 'A1B2C3',
          amount: 15000.0,
          currency: 'USD',
          paymentOption: 'FULL_AMOUNT',
          useLoyaltyPoints: false,
          agreeToBookingConditions: true,
          receiveSpecialOffers: false,
        },
      },
      'Payment with Discounts': {
        summary: 'Payment with loyalty points and promo code',
        description:
          'Process payment with discounts. Webhook will update paymentMethod, status, and transactionId.',
        value: {
          bookingCode: 'A1B2C3',
          amount: 15000.0,
          currency: 'USD',
          paymentOption: 'FULL_AMOUNT',
          useLoyaltyPoints: true,
          loyaltyPointsAmount: 3200,
          promoCode: 'SUMMER2025',
          agreeToBookingConditions: true,
          receiveSpecialOffers: true,
        },
      },
      'Webhook Update Example': {
        summary: 'Payment update from webhook (internal)',
        description:
          'Example of payment update from webhook callback with paymentMethod, status, and transactionId. Note: This is typically called by payment gateway webhook, not directly by client.',
        value: {
          bookingCode: 'A1B2C3',
          amount: 15000.0,
          currency: 'USD',
          paymentOption: 'FULL_AMOUNT',
          useLoyaltyPoints: false,
          agreeToBookingConditions: true,
          receiveSpecialOffers: false,
          paymentMethod: 'credit_card',
          status: 'COMPLETED',
          transactionId: 'txn_1234567890',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Payment processed successfully',
    schema: {
      example: {
        paymentId: '987654321',
        bookingCode: 'A1B2C3',
        amount: 15000.0,
        currency: 'USD',
        status: 'COMPLETED',
        paymentMethod: 'credit_card',
        transactionId: 'txn_1234567890',
        paidAt: '2025-11-01T10:35:00Z',
        totalBookingAmount: 15332.0,
        remainingBalance: 332.0,
        loyaltyPointsDiscount: 32.0,
        promoCodeDiscount: 0.0,
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid payment data or booking not found',
    schema: {
      example: {
        statusCode: 400,
        message: 'Booking with code ABC123 not found',
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async processPayment(
    @Body() dto: ProcessPaymentDto,
    @Req()
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): Promise<PaymentResponseDto> {
    const guestId = (req.user?.sub ?? req.user?.userId)?.toString();

    if (!guestId) {
      this.logger.error(
        'Authenticated user not found on request',
        new Error('User missing').stack,
        'BookingController',
        { headers: req.headers },
      );
      throw new UnauthorizedException('User not authenticated');
    }

    return this.bookingService.processPayment(dto, guestId);
  }

  @Get('payment/:bookingId')
  @ApiOperation({
    summary: 'Get payment history for a booking',
    description: 'Retrieves all payment records for a specific booking',
  })
  @ApiParam({
    name: 'bookingId',
    description: 'Booking ID to get payments for',
    example: '123456789',
  })
  @ApiResponse({
    status: 200,
    description: 'Payment history retrieved successfully',
    schema: {
      type: 'array',
      example: [
        {
          paymentId: '987654321',
          bookingId: '123456789',
          amount: 7666.0,
          currency: 'USD',
          status: 'COMPLETED',
          paymentMethod: 'credit_card',
          transactionId: 'txn_1234567890',
          paidAt: '2025-11-01T10:35:00Z',
          isActive: true,
          createdAt: '2025-11-01T10:35:00Z',
          updatedAt: '2025-11-01T10:35:00Z',
        },
        {
          paymentId: '987654322',
          bookingId: '123456789',
          amount: 7666.0,
          currency: 'USD',
          status: 'COMPLETED',
          paymentMethod: 'credit_card',
          transactionId: 'txn_1234567891',
          paidAt: '2025-11-05T14:20:00Z',
          isActive: true,
          createdAt: '2025-11-05T14:20:00Z',
          updatedAt: '2025-11-05T14:20:00Z',
        },
      ],
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found',
    schema: {
      example: {
        statusCode: 404,
        message: 'Booking with ID 123456789 not found',
        error: 'Not Found',
      },
    },
  })
  async getBookingPayments(@Param('bookingId') bookingId: string) {
    return this.bookingService.getBookingPayments(bookingId);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all bookings with advanced search and filters',
    description:
      'Returns all bookings with pagination and advanced filtering. Supports search by booking code/ID, guest name, date range, status, and sorting. If booking_code is provided, returns single booking detail.',
  })
  @ApiQuery({
    name: 'booking_code',
    required: false,
    type: String,
    description:
      'Optional: Booking code (6-character alphanumeric). If provided, returns detailed booking view.',
    example: 'A1B2C3',
  })
  @ApiQuery({
    name: 'booking_id',
    required: false,
    type: String,
    description: 'Optional: Search by specific booking ID',
    example: '123',
  })
  @ApiQuery({
    name: 'guest_name',
    required: false,
    type: String,
    description:
      'Optional: Search by guest first or last name (partial match supported)',
    example: 'John',
  })
  @ApiQuery({
    name: 'lock_code',
    required: false,
    type: String,
    description: 'Optional: Filter by unit lock code',
    example: '123456',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    description: 'Optional: Filter by booking status',
    example: 'CONFIRMED',
    enum: ['PENDING', 'CONFIRMED', 'BOOKED', 'CANCELLED', 'COMPLETED'],
  })
  @ApiQuery({
    name: 'start_date',
    required: false,
    type: String,
    description:
      'Optional: Filter by check-in date (from this date). Format: YYYY-MM-DD',
    example: '2025-01-01',
  })
  @ApiQuery({
    name: 'end_date',
    required: false,
    type: String,
    description:
      'Optional: Filter by check-in date (to this date). Format: YYYY-MM-DD',
    example: '2025-01-31',
  })
  @ApiQuery({
    name: 'today',
    required: false,
    type: Boolean,
    description:
      "Optional: Get only today's bookings (overrides start_date/end_date)",
    example: true,
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number for pagination (when returning all bookings)',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Items per page (when returning all bookings, max 100)',
    example: 20,
  })
  @ApiQuery({
    name: 'sort_by',
    required: false,
    type: String,
    description: 'Optional: Field to sort by',
    example: 'createdAt',
    enum: ['bookingId', 'createdAt', 'updatedAt', 'checkInDate', 'status'],
  })
  @ApiQuery({
    name: 'order',
    required: false,
    type: String,
    description: 'Optional: Sort order',
    example: 'DESC',
    enum: ['ASC', 'DESC'],
  })
  @ApiResponse({
    status: 200,
    description:
      'All bookings retrieved successfully (when no booking_code) or single booking (when booking_code provided)',
  })
  async getBookings(
    @Query('booking_code') bookingCode?: string,
    @Query('booking_id') bookingId?: string,
    @Query('guest_name') guestName?: string,
    @Query('lock_code') lockCode?: string,
    @Query('status') status?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('today') today?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('sort_by') sortBy?: string,
    @Query('order') order?: 'ASC' | 'DESC',
  ) {
    // If booking_code is provided, return that specific booking
    if (bookingCode) {
      return this.bookingService.getBookingDetailByCode(bookingCode);
    }

    // Build filters for list view
    const filters: BookingListFilterDto = {
      bookingId,
      bookingCode,
      guestName,
      lockCode,
      status,
      startDate,
      endDate,
      today: today === 'true',
      page: page || 1,
      limit: limit || 20,
      sortBy,
      order,
    };

    return this.bookingService.getAdminBookings(filters);
  }

  @Get('booking-cart-details/:cartId')
  @ApiOperation({
    summary: 'Get booking details by cart ID (booking-cart-details)',
    description:
      'Returns full booking details (guest info, booking code, units, product images, pricing, payments) for the booking created from the given cart ID.',
  })
  @ApiParam({
    name: 'cartId',
    type: String,
    description: 'Cart ID used to create the booking',
    example: '123',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking details retrieved successfully for the given cart ID',
    type: BookingDetailDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Booking not found for the given cart ID',
  })
  async getBookingDetailByCartId(@Param('cartId') cartId: string) {
    return this.bookingService.getBookingDetailByCartId(cartId);
  }

  @Get('booking-requests')
  @ApiTags('Booking', 'Guest request status')
  @ApiOperation({
    summary: 'Get special requests for a guest (Request Status)',
    description:
      'Guest-facing list of special requests across bookings (pagination). Per-booking create/update: POST /api/booking/booking-special-requests. Query: guestId, page, limit.',
  })
  @ApiQuery({
    name: 'guestId',
    required: true,
    description: 'Guest ID (logged-in user)',
    example: '26',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 100 })
  @ApiResponse({
    status: 200,
    description:
      'Paginated list of special requests (data, total, page, limit)',
    schema: {
      example: {
        data: [
          {
            bookingId: '123',
            bookingCode: 'A1B2C3',
            status: 'CONFIRMED',
            bookingDate: '2025-12-07',
            requestedDate: '2025-12-18T10:00:00Z',
            subject: 'Early check-in',
            message: 'We would like to check in by 2 PM.',
          },
        ],
        total: 1,
        page: 1,
        limit: 100,
      },
    },
  })
  async getGuestSpecialRequests(@Query() query: GuestSpecialRequestsQueryDto) {
    const page = query.page != null ? Number(query.page) : 1;
    const limit = query.limit != null ? Number(query.limit) : 100;
    return this.bookingService.getSpecialRequestsByGuestId({
      guestId: query.guestId,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? Math.min(100, Math.max(1, limit)) : 100,
    });
  }

  @Post('generate-lock-code')
  @ApiOperation({
    summary: 'Generate a new unique lock code for a booking',
    description:
      'Generates a new secure, unique lock code for all active units of a booking identified by booking_code. Ensures the lock code is different from the booking code and unique across active bookings.',
  })
  @ApiBody({
    type: BookingLockCodeDto,
    description: 'Booking code payload',
    examples: {
      default: {
        summary: 'Generate lock code for booking',
        value: {
          bookingCode: 'BK123456',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Lock code generated successfully',
    schema: {
      example: {
        status: 'success',
        booking_code: 'BK123456',
        units: [
          { booking_unit_id: '101', lock_code: '123456' },
          { booking_unit_id: '102', lock_code: '987654' },
        ],
      },
    },
  })
  async generateLockCode(@Body() body: BookingLockCodeDto): Promise<{
    status: 'success';
    booking_code: string;
    units: { booking_unit_id: string; lock_code: string }[];
  }> {
    const result = await this.bookingService.generateLockCodeForBooking(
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

  @Put('generate-lock-code')
  @ApiOperation({
    summary: 'Update (regenerate) lock codes for a booking',
    description:
      'Regenerates and assigns new unique lock codes for all active units of the booking. Use when lock codes need to be refreshed. Same body as POST; creates codes if none exist, or updates (replaces) existing lock codes.',
  })
  @ApiBody({
    type: BookingLockCodeDto,
    description: 'Booking code',
    examples: {
      default: {
        summary: 'Update lock codes for booking',
        value: { bookingCode: 'BK123456' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Lock codes updated successfully',
    schema: {
      example: {
        status: 'success',
        booking_code: 'BK123456',
        units: [
          { booking_unit_id: '101', lock_code: '123456' },
          { booking_unit_id: '102', lock_code: '987654' },
        ],
      },
    },
  })
  async updateLockCode(@Body() body: BookingLockCodeDto): Promise<{
    status: 'success';
    booking_code: string;
    units: { booking_unit_id: string; lock_code: string }[];
  }> {
    const result = await this.bookingService.generateLockCodeForBooking(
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

  @Get('public-details/:bookingCode')
  @ApiOperation({
    summary: 'Get booking details by booking code (public)',
    description:
      'No authentication required. Returns the same booking detail payload as lookup by booking code when the guest has the code (e.g. from confirmation email).',
  })
  @ApiParam({
    name: 'bookingCode',
    description: 'Booking code',
    example: 'A1B2C3',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking details retrieved successfully',
    type: BookingDetailDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Booking not found',
  })
  async getPublicBookingDetailsByCode(
    @Param('bookingCode') bookingCode: string,
  ): Promise<BookingDetailDto> {
    const code = String(bookingCode ?? '').trim();
    if (!code) {
      throw new BadRequestException('bookingCode is required');
    }
    return this.bookingService.getBookingDetailByCode(code);
  }

  @Get(['confirmation-details/:bookingIdOrCode'])
  @ApiOperation({
    summary: 'Get booking confirmation details by booking ID or code',
    description:
      'Returns full booking details only when the booking is active, status is CONFIRMED, and payment is not blocking (latest payment not PENDING or FAILED; if there are no payment rows yet, booking must not still be PENDING). If payment is pending or failed, returns a warning with a specific message and no booking data.',
  })
  @ApiParam({
    name: 'bookingIdOrCode',
    description: 'Booking ID (numeric) OR Booking code (6-char alphanumeric)',
    examples: {
      bookingId: { summary: 'Booking ID', value: '123456789' },
      bookingCode: { summary: 'Booking code', value: 'A1B2C3' },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Success response or warning response',
    schema: {
      oneOf: [
        {
          example: {
            status: 'success',
            data: {
              bookingId: '123456789',
              bookingCode: 'A1B2C3',
              status: 'CONFIRMED',
              isActive: true,
            },
          },
        },
        {
          example: {
            status: 'warning',
            message: 'No such booking details available',
          },
        },
        {
          example: {
            status: 'warning',
            message:
              'Your payment is still pending. Booking confirmation will be available once payment completes successfully.',
          },
        },
        {
          example: {
            status: 'warning',
            message:
              'Payment was unsuccessful. Please complete payment to view your booking confirmation.',
          },
        },
      ],
    },
  })
  async getBookingConfirmationDetailsByBookingId(
    @Param('bookingIdOrCode') bookingIdOrCode: string,
  ) {
    return this.bookingService.getBookingConfirmationDetails(bookingIdOrCode);
  }

  @Get('invoice/:bookingIdOrCode')
  @ApiOperation({
    summary: 'Download booking invoice PDF',
    description:
      'Uses the same on-the-fly invoice generation flow as /api/admin/booking/invoice-test/:bookingCode and streams the generated PDF. Accepts booking ID or booking code.',
  })
  @ApiParam({
    name: 'bookingIdOrCode',
    description:
      'Booking ID (numeric string) or 6-character alphanumeric booking code',
    examples: {
      bookingId: { summary: 'Booking ID', value: '123456789' },
      bookingCode: { summary: 'Booking code', value: 'A1B2C3' },
    },
  })
  @ApiProduces('application/pdf')
  @ApiResponse({
    status: 200,
    description: 'PDF attachment (generated on-the-fly)',
  })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async downloadBookingInvoice(
    @Param('bookingIdOrCode') bookingIdOrCode: string,
    @Res() res: Response,
  ): Promise<void> {
    const raw = String(bookingIdOrCode ?? '').trim();
    const isBookingCode = /^[A-Z0-9]{6}$/i.test(raw);
    const bookingCode = isBookingCode
      ? raw
      : (await this.bookingService.getBookingDetail(raw)).bookingCode || raw;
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

  @Get(':identifier')
  @ApiOperation({
    summary: 'Get booking details by booking code or ID',
    description:
      'Returns booking details by booking code (6-character alphanumeric) or booking ID. Automatically detects: if 6-character alphanumeric, treats as booking code; otherwise treats as booking ID.',
  })
  @ApiParam({
    name: 'identifier',
    type: String,
    description:
      'Booking code (6-character alphanumeric like A1B2C3) or Booking ID (numeric). Automatically detected.',
    example: 'A1B2C3',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking details retrieved successfully',
    type: BookingDetailDto,
    schema: {
      example: {
        bookingId: '123456789',
        bookingCode: 'A1B2C3',
        guestId: '789',
        cartId: '123',
        status: 'CONFIRMED',
        checkInDate: '2025-12-07',
        checkOutDate: '2025-12-10',
        checkInTime: '03:00 PM',
        checkOutTime: '11:00 AM',
        totalAmount: 1150.0,
        totalGuests: 4,
        guestCountBreakdown: {
          adult: 2,
          child: 1,
          pet: 1,
          total: 4,
        },
        isActive: true,
        createdAt: '2025-12-18T10:00:00Z',
        updatedAt: '2025-12-18T10:00:00Z',
        units: [
          {
            bookingUnitId: '101',
            productId: '3',
            unitId: '3',
            startDate: '2025-12-07T15:00:00.000Z',
            endDate: '2025-12-10T11:00:00.000Z',
            checkInTime: '03:00 PM',
            checkOutTime: '11:00 AM',
            guestsCount: 4,
            quantity: 1,
            durationUnit: 'day',
            rateSnapshot: {
              productCodeId: 123,
              productCode: 'CABIN-001',
              totalMinPrice: 1000.0,
              currencyCode: 'USD',
              stayNight: 3,
              numberOfGuests: 4,
            },
            policySnapshot: {
              policyId: '123',
              checkInTime: '03:00 PM',
              checkOutTime: '11:00 AM',
              petsAllowed: false,
              wheelchairAccessible: true,
            },
            isActive: true,
            guests: [
              {
                bookingGuestId: '201',
                firstName: 'John',
                lastName: 'Doe',
                email: 'john.doe@example.com',
                phone: '+1234567890',
                type: 'ADULT',
                isActive: true,
                createdAt: '2025-12-18T10:00:00Z',
                updatedAt: '2025-12-18T10:00:00Z',
              },
            ],
            product: {
              productId: 3,
              name: 'Trackside Bunk House',
              productCode: 'CABIN-001',
            },
            unit: {
              unitId: 3,
              name: 'Unit A3',
              unitCode: 'A3',
            },
          },
        ],
        pricing: {
          bookingPricingId: '301',
          subtotal: 1000.0,
          taxAmount: 100.0,
          serviceFee: 50.0,
          discountAmount: 0.0,
          totalAmount: 1150.0,
          currency: 'USD',
          pricingBreakdown: {
            items: [
              {
                productId: '3',
                unitPrice: 333.33,
                quantity: 1,
                itemTotal: 1000.0,
              },
            ],
            subtotal: 1000.0,
            tax: 100.0,
            serviceFee: 50.0,
            total: 1150.0,
          },
          createdAt: '2025-12-18T10:00:00Z',
          updatedAt: '2025-12-18T10:00:00Z',
        },
        payments: [
          {
            paymentId: '401',
            amount: 500.0,
            currency: 'USD',
            status: 'COMPLETED',
            paymentMethod: 'CREDIT_CARD',
            transactionId: 'TXN123456',
            paidAt: '2025-12-18T10:30:00Z',
            createdAt: '2025-12-18T10:30:00Z',
          },
        ],
        guest: {
          guestId: 789,
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '+1234567890',
        },
      },
    },
  })
  async getBookingDetailByIdentifier(@Param('identifier') identifier: string) {
    // Check if it's a booking code (6-character alphanumeric)
    const isBookingCode = /^[A-Z0-9]{6}$/i.test(identifier);

    if (isBookingCode) {
      // It's a booking code
      return this.bookingService.getBookingDetailByCode(identifier);
    } else {
      // Assume it's a booking ID
      return this.bookingService.getBookingDetail(identifier);
    }
  }
}
