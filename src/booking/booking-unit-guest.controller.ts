import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  BadRequestException,
  UseGuards,
  UnauthorizedException,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import {
  BookingGuest,
  CreateBookingGuestDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { AdminBookingGuestService } from './admin-booking-guest/admin-booking-guest.service';

@ApiTags('Booking Unit Guests')
@Controller('booking/units')
export class BookingUnitGuestController {
  constructor(
    private readonly adminBookingGuestService: AdminBookingGuestService,
    private readonly logger: WinstonLogger,
  ) {}

  // Single or multiple guests → /api/booking/units/guests (bookingUnitId in body)
  @Post('guests')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Add guest(s) to booking unit',
    description:
      'Creates one or more booking_guests records for the given booking unit. Defaults type to ADULT if not provided and enforces adult/child capacity from booking_units.attribute.',
  })
  @ApiBody({
    description:
      'Single guest object or array of guest objects. Each object must include bookingUnitId. For each item type defaults to ADULT when omitted.',
    schema: {
      oneOf: [
        {
          type: 'object',
          properties: {
            firstName: { type: 'string', example: 'John' },
            bookingUnitId: { type: 'string', example: '123' },
            lastName: { type: 'string', example: 'Doe' },
            email: { type: 'string', example: 'john@example.com' },
            phone: { type: 'string', example: '+1234567890' },
            type: {
              type: 'string',
              example: 'ADULT',
              description: 'Optional; defaults to ADULT when not provided',
            },
            createdBy: {
              type: 'string',
              example: 'web-portal',
            },
          },
          required: ['firstName', 'bookingUnitId'],
        },
        {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              firstName: { type: 'string', example: 'John' },
              bookingUnitId: { type: 'string', example: '123' },
              lastName: { type: 'string', example: 'Doe' },
              email: { type: 'string', example: 'john@example.com' },
              phone: { type: 'string', example: '+1234567890' },
              type: {
                type: 'string',
                example: 'ADULT',
                description: 'Optional; defaults to ADULT when not provided',
              },
              createdBy: {
                type: 'string',
                example: 'web-portal',
              },
            },
            required: ['firstName', 'bookingUnitId'],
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
      'Bad request – validation failed or adult/child capacity exceeded for this booking unit',
  })
  @ApiResponse({
    status: 404,
    description: 'Booking unit not found',
  })
  async addMultipleGuestsToBookingUnit(
    @Req() req: Request,
    @Body() body: CreateBookingGuestDto | CreateBookingGuestDto[],
  ): Promise<BookingGuest | BookingGuest[]> {
    const guestId = req.headers['x-aoap-sub'] as string | undefined;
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

    const results: BookingGuest[] = [];
    for (const dto of dtos) {
      if (!dto.createdBy) {
        dto.createdBy = guestId;
      }
      const created = await this.adminBookingGuestService.createBookingGuest(dto);
      results.push(created);
    }

    return isArray ? results : results[0];
  }
}

