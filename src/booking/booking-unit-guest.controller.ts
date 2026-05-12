import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Patch,
  Param,
  BadRequestException,
  Query,
  UnauthorizedException,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  BookingGuest,
  CreateBookingGuestDto,
  GuestsRepo,
  UpdateBookingGuestDto,
  UpdateBookingGuestWaiverDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { AdminBookingGuestService } from './admin-booking-guest/admin-booking-guest.service';

@ApiTags('Booking Unit Guests')
@Controller('booking/units')
export class BookingUnitGuestController {
  constructor(
    private readonly adminBookingGuestService: AdminBookingGuestService,
    private readonly guestsRepo: GuestsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  private getGuestIdFromBearerToken(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    const bearerToken = Array.isArray(authHeader) ? authHeader[0] : authHeader;

    if (!bearerToken?.startsWith('Bearer ')) {
      return undefined;
    }

    const token = bearerToken.slice('Bearer '.length);
    const payloadPart = token.split('.')[1];
    if (!payloadPart) {
      return undefined;
    }

    try {
      const normalizedPayload = payloadPart
        .replace(/-/g, '+')
        .replace(/_/g, '/');
      const paddedPayload =
        normalizedPayload +
        '='.repeat((4 - (normalizedPayload.length % 4)) % 4);
      const decodedPayload = Buffer.from(paddedPayload, 'base64').toString(
        'utf-8',
      );
      const payload = JSON.parse(decodedPayload) as { sub?: string | number };
      return payload.sub?.toString();
    } catch {
      return undefined;
    }
  }

  // Single or multiple guests → /api/booking/units/guests (bookingUnitId in body)
  @Post('guests')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add guest(s) to booking unit',
    description:
      'Creates one or more booking_guests records for the given booking unit. Defaults type to ADULT if not provided and enforces adult/child capacity from booking_units.attribute.',
  })
  @ApiBody({
    description:
      'Single guest object or array of guest objects. Each object must include bookingUnitId, firstName, and email. Total guests per unit cannot exceed the unit booked capacity.',
    schema: {
      oneOf: [
        {
          type: 'object',
          properties: {
            bookingUnitId: { type: 'string', example: '123' },
            firstName: { type: 'string', example: 'John' },
            lastName: { type: 'string', example: 'Doe' },
            email: { type: 'string', example: 'john@example.com' },
            phone: { type: 'string', example: '+1234567890' },
            type: {
              type: 'string',
              example: 'ADULT',
              description: 'Optional; defaults to ADULT when not provided',
            },
          },
          required: ['firstName', 'bookingUnitId', 'email'],
        },
        {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              bookingUnitId: { type: 'string', example: '123' },
              firstName: { type: 'string', example: 'John' },
              lastName: { type: 'string', example: 'Doe' },
              email: { type: 'string', example: 'john@example.com' },
              phone: { type: 'string', example: '+1234567890' },
              type: {
                type: 'string',
                example: 'ADULT',
                description: 'Optional; defaults to ADULT when not provided',
              },
            },
            required: ['firstName', 'bookingUnitId', 'email'],
          },
        },
      ],
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Booking guest(s) created successfully',
  })
  @ApiResponse({
    status: 400,
    description:
      'Bad request – validation failed, email missing, or guest count would exceed unit booked capacity',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking unit not found',
  })
  async addMultipleGuestsToBookingUnit(
    @Req() req: Request,
    @Body() body: CreateBookingGuestDto | CreateBookingGuestDto[],
  ): Promise<BookingGuest | BookingGuest[]> {
    const guestId = this.getGuestIdFromBearerToken(req);
    if (!guestId) {
      throw new UnauthorizedException('User not identified from token');
    }

    const isArray = Array.isArray(body);
    const dtos = (isArray ? body : [body]) as CreateBookingGuestDto[];

    this.logger.log('Creating booking unit guest(s)', this.constructor.name, {
      bookingUnitIds: dtos.map((d) => d.bookingUnitId),
      count: dtos.length,
      guestId,
    });

    if (dtos.length === 0) {
      throw new BadRequestException('At least one guest is required');
    }

    const createdByDisplay = await this.resolveActorDisplay(guestId);
    const results: BookingGuest[] = [];
    for (const dto of dtos) {
      if (!dto.createdBy) {
        dto.createdBy = createdByDisplay;
      }
      const created =
        await this.adminBookingGuestService.createBookingGuest(dto);
      results.push(created);
    }

    return isArray ? results : results[0];
  }

  /**
   * Resolve human-readable creator/updater name from JWT guest
   */
  private async resolveActorDisplay(
    guestId: string | undefined,
  ): Promise<string> {
    if (!guestId) return 'system';
    try {
      const guest = await this.guestsRepo.validateUserById(guestId);
      const guestRecord = guest as {
        email?: string;
        profile?: { firstName?: string; lastName?: string };
      };
      const firstName = guestRecord.profile?.firstName;
      const lastName = guestRecord.profile?.lastName;
      const email = guestRecord.email;
      const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
      if (fullName) return fullName;
      if (email) return email;
    } catch {
      // ignore
    }
    return guestId;
  }

  @Put('guests')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update a booking unit guest',
    description:
      'Updates an existing booking guest by bookingGuestId. Optional fields: firstName, lastName, email, phone, type, isActive, waiverSigned. updatedBy is set from the authenticated user if not provided.',
  })
  @ApiBody({
    description: 'Booking guest ID and fields to update',
    schema: {
      type: 'object',
      required: ['bookingGuestId'],
      properties: {
        bookingGuestId: { type: 'string', example: '1' },
        firstName: { type: 'string', example: 'John' },
        lastName: { type: 'string', example: 'Doe' },
        email: { type: 'string', example: 'john@example.com' },
        phone: { type: 'string', example: '+1234567890' },
        type: { type: 'string', example: 'ADULT' },
        isActive: { type: 'boolean', example: true },
        waiverSigned: { type: 'boolean', example: true },
        updatedBy: { type: 'string', example: 'Jane Doe' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Booking guest updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request – validation failed' })
  @ApiResponse({ status: 404, description: 'Booking guest not found' })
  async updateBookingUnitGuest(
    @Req() req: Request,
    @Body() dto: UpdateBookingGuestDto,
  ): Promise<BookingGuest> {
    const guestId = this.getGuestIdFromBearerToken(req);
    if (!dto.updatedBy) {
      dto.updatedBy = await this.resolveActorDisplay(guestId);
    }
    return this.adminBookingGuestService.updateBookingGuest(dto);
  }

  @Patch('guests/:bookingGuestId/waiver')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update waiver signed status for a booking unit guest',
    description:
      'Sets booking.booking_guests.waiver_signed. Requires Bearer token; updatedBy defaults from the authenticated user.',
  })
  @ApiParam({
    name: 'bookingGuestId',
    description: 'Booking guest ID',
    example: '1',
  })
  @ApiBody({ type: UpdateBookingGuestWaiverDto })
  @ApiResponse({
    status: 200,
    description: 'Waiver status updated',
  })
  @ApiResponse({ status: 401, description: 'User not identified from token' })
  @ApiResponse({ status: 404, description: 'Booking guest not found' })
  async updateBookingUnitGuestWaiver(
    @Req() req: Request,
    @Param('bookingGuestId') bookingGuestId: string,
    @Body() body: UpdateBookingGuestWaiverDto,
  ): Promise<BookingGuest> {
    const guestId = this.getGuestIdFromBearerToken(req);
    if (!guestId) {
      throw new UnauthorizedException('User not identified from token');
    }
    const updatedBy =
      body.updatedBy ?? (await this.resolveActorDisplay(guestId));
    return this.adminBookingGuestService.updateBookingGuest({
      bookingGuestId,
      waiverSigned: body.waiverSigned,
      updatedBy,
    });
  }

  @Get('guests')
  @ApiOperation({
    summary: 'List guests by booking code',
    description:
      'Returns guests grouped by booking unit for the given booking. Pass bookingCode (or bookingId) to get booking id and list of units with their guests.',
  })
  @ApiQuery({
    name: 'bookingCode',
    required: true,
    type: String,
    description: 'Booking code (e.g. BK123456)',
    example: 'BK123456',
  })
  @ApiResponse({
    status: 200,
    description:
      'Booking with units and guests. Each unit includes bookingUnitName, bookedForGuests (e.g. 4 or 5), and guests list.',
    schema: {
      example: {
        bookingId: '1',
        bookingCode: 'BK123456',
        units: [
          {
            bookingUnitId: '10',
            bookingUnitName: 'Blue Duplex D Cabins',
            bookedForGuests: 4,
            startDate: '2026-01-24',
            endDate: '2026-01-27',
            guests: [
              {
                bookingGuestId: '1',
                firstName: 'John',
                lastName: 'Doe',
                email: 'john@example.com',
                phone: '+1234567890',
                type: 'ADULT',
                isActive: true,
                waiverSigned: false,
              },
            ],
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async listGuestsByBookingCode(
    @Query('bookingCode') bookingCode: string,
  ): Promise<{
    bookingId: string;
    bookingCode: string;
    units: Array<{
      bookingUnitId: string;
      bookingUnitName: string;
      bookedForGuests: number;
      startDate?: string | null;
      endDate?: string | null;
      guests: BookingGuest[];
    }>;
  }> {
    if (!bookingCode?.trim()) {
      throw new BadRequestException('bookingCode is required');
    }
    return this.adminBookingGuestService.getGuestsByBookingCode(
      bookingCode.trim(),
    );
  }
}
