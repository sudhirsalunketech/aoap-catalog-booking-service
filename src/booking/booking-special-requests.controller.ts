import { BookingService } from '@/booking/booking.service';
import {
  CreateOrUpdateSpecialRequestBodyDto,
  UpdateBookingSpecialRequestsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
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

/**
 * Booking special requests: list (logged-in guest), create/update, fetch by booking code.
 */
@ApiTags('Booking special requests')
@Controller('booking/booking-special-requests')
export class BookingSpecialRequestsController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly logger: WinstonLogger,
  ) {}

  /** Same guest resolution as GET /api/booking/my-bookings. */
  private resolveGuestIdFromRequest(
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): string {
    const guestIdFromUser = (req.user?.sub ?? req.user?.userId)?.toString();
    const rawGuestIdHeader =
      req.headers['x-aoap-sub'] ??
      req.headers['x-guest-id'] ??
      req.headers['x-guestid'];
    const guestIdFromHeader = Array.isArray(rawGuestIdHeader)
      ? rawGuestIdHeader[0]
      : rawGuestIdHeader;
    let guestId =
      guestIdFromUser ?? guestIdFromHeader?.toString();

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
            'BookingSpecialRequests',
          );
        }
      }
    }

    if (!guestId) {
      throw new UnauthorizedException('User not authenticated');
    }
    return guestId;
  }

  private static readonly SUBJECT_MAX = 500;
  private static readonly MESSAGE_MAX = 5000;

  /** Required trimmed subject/message; blocks control chars, file-extension patterns, SQL/script-like text. */
  private validateSpecialRequestSubjectAndMessage(
    subject: string,
    message: string,
  ): { subject: string; message: string } {
    const sub = typeof subject === 'string' ? subject.trim() : '';
    const msg = typeof message === 'string' ? message.trim() : '';
    if (!sub) {
      throw new BadRequestException('subject is required and cannot be blank');
    }
    if (!msg) {
      throw new BadRequestException('message is required and cannot be blank');
    }
    if (sub.length > BookingSpecialRequestsController.SUBJECT_MAX) {
      throw new BadRequestException(
        `subject must be at most ${BookingSpecialRequestsController.SUBJECT_MAX} characters`,
      );
    }
    if (msg.length > BookingSpecialRequestsController.MESSAGE_MAX) {
      throw new BadRequestException(
        `message must be at most ${BookingSpecialRequestsController.MESSAGE_MAX} characters`,
      );
    }
    const text = `${sub}\n${msg}`;
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
      throw new BadRequestException(
        'subject and message cannot contain control characters',
      );
    }
    if (
      /\.(exe|bat|cmd|com|pif|scr|dll|jsp|asp|aspx|php\d?|phar|sql|sh|ps1|vbs|wasm)(\b|[\s'"?)])/i.test(
        text,
      )
    ) {
      throw new BadRequestException(
        'subject and message cannot contain disallowed file-type or extension patterns',
      );
    }
    if (
      /\b(ALTER\s+TABLE|DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE\s+TABLE|CREATE\s+TABLE|INSERT\s+INTO|DELETE\s+FROM|UNION\s+(ALL\s+)?SELECT|;\s*(DROP|DELETE|INSERT|ALTER|TRUNCATE|UPDATE))\b/i.test(
        text,
      ) ||
      /\bEXEC\s*\(|\bEXECUTE\s*\(|xp_cmdshell|sp_executesql\b/i.test(text)
    ) {
      throw new BadRequestException(
        'subject and message cannot contain SQL or database command patterns',
      );
    }
    if (/<script[\s/>]|javascript:\s*|on\w+\s*=\s*['"]?/i.test(text)) {
      throw new BadRequestException(
        'subject and message cannot contain script-like content',
      );
    }
    return { subject: sub, message: msg };
  }

  private validateBookingCode(code: unknown): string {
    const c = typeof code === 'string' ? code.trim() : '';
    if (!c) {
      throw new BadRequestException('bookingCode is required');
    }
    if (!/^[A-Za-z0-9]+$/.test(c) || c.length < 4 || c.length > 32) {
      throw new BadRequestException('Invalid bookingCode format');
    }
    return c;
  }

  @Get()
  @ApiOperation({
    summary: 'All special requests for logged-in guest',
    description:
      'Returns paginated special requests for the authenticated guest (same auth as my-bookings). Each row includes booking status. Optional page & limit. For one booking use GET .../booking-special-requests/{bookingCode}.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 100 })
  @ApiResponse({
    status: 200,
    description: 'Paginated special requests (data includes booking status)',
  })
  @ApiResponse({ status: 401, description: 'User not authenticated' })
  async listSpecialRequestsForLoggedInGuest(
    @Req() req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const guestId = this.resolveGuestIdFromRequest(req);
    const p = page != null ? Number(page) : 1;
    const l = limit != null ? Number(limit) : 100;
    return this.bookingService.getSpecialRequestsByGuestId({
      guestId,
      page: Number.isFinite(p) ? p : 1,
      limit: Number.isFinite(l) ? Math.min(100, Math.max(1, l)) : 100,
    });
  }

  @Post()
  @ApiOperation({
    summary: 'Create or update special request (one API for both)',
    description:
      'Send booking code and subject/message. Allowed only when booking is active, not CHECKED_IN/CHECKED_OUT, and check-in date has not passed.',
  })
  @ApiBody({
    description:
      'Either { bookingCode, subject, message } or { bookingCode, specialRequests: { subject, message } }',
    schema: {
      oneOf: [
        {
          type: 'object',
          required: ['bookingCode', 'subject', 'message'],
          properties: {
            bookingCode: { type: 'string', example: 'BK1234' },
            subject: { type: 'string', example: 'Early check-in request' },
            message: {
              type: 'string',
              example: 'We would like to check in by 2 PM if possible.',
            },
          },
        },
        {
          type: 'object',
          required: ['bookingCode', 'specialRequests'],
          properties: {
            bookingCode: { type: 'string', example: 'BK1234' },
            specialRequests: {
              type: 'object',
              required: ['subject', 'message'],
              properties: {
                subject: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      ],
    },
  })
  @ApiResponse({ status: 200, description: 'Special request saved successfully' })
  @ApiResponse({
    status: 400,
    description:
      'Bad request – invalid/missing subject or message, disallowed patterns, invalid bookingCode, or booking not eligible',
  })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async upsertSpecialRequests(
    @Req() req: Request,
    @Body()
    body:
      | UpdateBookingSpecialRequestsDto
      | (CreateOrUpdateSpecialRequestBodyDto & { specialRequests?: unknown }),
  ) {
    let dto: UpdateBookingSpecialRequestsDto;
    if (
      typeof (body as CreateOrUpdateSpecialRequestBodyDto).subject ===
        'string' &&
      typeof (body as CreateOrUpdateSpecialRequestBodyDto).message === 'string'
    ) {
      const b = body as CreateOrUpdateSpecialRequestBodyDto;
      dto = {
        bookingCode: b.bookingCode,
        specialRequests: {
          subject: b.subject,
          message: b.message,
        },
      };
    } else if (
      (body as UpdateBookingSpecialRequestsDto).specialRequests &&
      typeof (body as UpdateBookingSpecialRequestsDto).specialRequests ===
        'object'
    ) {
      const raw = body as UpdateBookingSpecialRequestsDto;
      const sr = raw.specialRequests;
      if (
        !sr.subject ||
        !sr.message ||
        typeof sr.subject !== 'string' ||
        typeof sr.message !== 'string'
      ) {
        throw new BadRequestException(
          'specialRequests must contain subject and message (non-empty strings)',
        );
      }
      dto = {
        bookingCode: raw.bookingCode,
        specialRequests: {
          subject: sr.subject,
          message: sr.message,
        },
      };
    } else {
      throw new BadRequestException(
        'Provide either (bookingCode, subject, message) or (bookingCode, specialRequests with subject and message)',
      );
    }
    const bookingCode = this.validateBookingCode(dto.bookingCode);
    const { subject, message } = this.validateSpecialRequestSubjectAndMessage(
      dto.specialRequests.subject,
      dto.specialRequests.message,
    );
    dto = {
      bookingCode,
      specialRequests: { subject, message },
    };
    const actor =
      (req.headers['x-aoap-sub'] as string) ||
      (req as { user?: { userId?: string; sub?: string } }).user?.userId ||
      (req as { user?: { userId?: string; sub?: string } }).user?.sub ||
      'system';
    const booking = await this.bookingService.updateBookingSpecialRequests(
      dto,
      actor,
    );
    this.logger.log('Booking special request saved', 'BookingSpecialRequests', {
      bookingCode: booking.bookingCode,
    });
    return {
      bookingCode: booking.bookingCode,
      specialRequests: dto.specialRequests,
      message: 'Special request saved successfully',
    };
  }

  @Get('active-upcoming')
  @ApiOperation({
    summary: 'Active + upcoming bookings in one list (logged-in guest)',
    description:
      'Single merged list: bookingId, bookingCode, status, checkInDate, checkOutDate. Sorted by check-in. Same auth as other special-request GETs.',
  })
  @ApiResponse({
    status: 200,
    description: 'Merged bookings array',
    schema: {
      example: {
        bookings: [
          {
            bookingId: 1,
            bookingCode: 'A1B2C3',
            status: 'CHECKED_IN',
            checkInDate: '2026-03-10',
            checkOutDate: '2026-03-20',
          },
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
  async getActiveUpcomingForLoggedInGuest(
    @Req() req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ) {
    const guestId = this.resolveGuestIdFromRequest(req);
    const r =
      await this.bookingService.getActiveUpcomingBookingCodesForGuest(guestId);
    const seen = new Set<number>();
    const rows: Array<{
      bookingId: number;
      bookingCode: string;
      status: string;
      checkInDate: string | null;
      checkOutDate: string | null;
    }> = [];
    for (const b of [...r.active, ...r.upcoming]) {
      if (seen.has(b.bookingId)) {
        continue;
      }
      seen.add(b.bookingId);
      rows.push({
        bookingId: b.bookingId,
        bookingCode: b.bookingCode ?? '',
        status: b.status ?? '',
        checkInDate: b.checkInDate,
        checkOutDate: b.checkOutDate,
      });
    }
    rows.sort((a, b) => {
      const da = a.checkInDate ?? '';
      const db = b.checkInDate ?? '';
      return da.localeCompare(db);
    });
    return { bookings: rows };
  }

  @Get(':bookingCode')
  @ApiOperation({
    summary: 'Get special requests for a booking',
    description: 'Returns special requests (JSON) for the given booking code.',
  })
  @ApiParam({
    name: 'bookingCode',
    description: 'Booking code',
    example: 'BK1234',
  })
  @ApiResponse({ status: 200, description: 'Special requests for the booking' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getSpecialRequests(@Param('bookingCode') bookingCode: string) {
    return this.bookingService.getBookingSpecialRequests(bookingCode);
  }
}
