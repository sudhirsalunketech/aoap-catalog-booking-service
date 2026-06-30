import {
  ActivitiesRepo,
  Booking,
  BookingDetailDto,
  BookingListFilterDto,
  BookingRequestsRepo,
  BookingsRepo,
  BookingStatusEnum,
  CartRepo,
  CreateBookingDto,
  ExportRepo,
  ExportRequestDto,
  PaymentRepo,
  PaymentResponseDto,
  PaymentStatusEnum,
  PrepareExportOptions,
  ProcessPaymentDto,
  UserBookingListDto,
  UserBookingListFilterDto,
  UserBookingSummaryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  removeAuditFields,
  parseCalendarDate,
  toYmd,
} from '@aoap/aoap-data-layer/dist/utils';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  type BookingDetailLike,
  resolveGuestNameFromBookingDetail,
  sendBookingSlackNotificationInBackground,
} from '@/common/notifications/booking-slack-notification.helper';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AdminBookingService } from './admin-booking/admin-booking.service';
import { resolveBookingPaymentTotals } from './admin-booking/booking-email-shared';

export type BookingConfirmationDetailsResponse =
  | {
      status: 'success' | 'warning';
      message?: string;
      paymentType: 'partial' | 'full';
      paymentUrl: string | null;
      data: BookingDetailDto;
    }
  | {
      status: 'warning';
      message: string;
    };

@Injectable()
export class BookingService {
  private readonly context = BookingService.name;

  constructor(
    private readonly bookingsRepo: BookingsRepo,
    private readonly bookingRequestsRepo: BookingRequestsRepo,
    private readonly paymentRepo: PaymentRepo,
    private readonly cartRepo: CartRepo,
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
    private readonly activitiesRepo: ActivitiesRepo,
    private readonly adminBookingService: AdminBookingService,
    private readonly exportService: ExportRepo,
  ) {}

  async getAdminBookings(filters: BookingListFilterDto) {
    this.logger.log('Fetching admin booking list', this.context, { filters });
    return this.bookingsRepo.getBookingList(filters);
  }

  async getUserBookings(
    guestId: number | string,
    filters?: UserBookingListFilterDto,
  ): Promise<UserBookingListDto> {
    this.logger.log('Fetching user bookings', this.context, {
      guestId,
      filters,
    });
    const result = await this.bookingsRepo.getUserBookings(guestId, filters);
    await this.enrichUserBookingsWithPaymentUrls(result);
    return result;
  }

  /**
   * Adds paymentUrl (Stripe balance checkout) for PARTIALLY_CONFIRMED bookings
   * with remaining balance due.
   */
  private async enrichUserBookingsWithPaymentUrls(
    list: UserBookingListDto,
  ): Promise<void> {
    const summaries = [
      ...(list.active ?? []),
      ...(list.upcoming ?? []),
      ...(list.past ?? []),
    ].filter(
      (summary) =>
        String(summary.status).toUpperCase() ===
          BookingStatusEnum.PARTIALLY_CONFIRMED && !summary.isBalancePaid,
    );

    await Promise.all(
      summaries.map((summary) =>
        this.attachPartialPaymentUrlToSummary(summary),
      ),
    );
  }

  private async attachPartialPaymentUrlToSummary(
    summary: UserBookingSummaryDto,
  ): Promise<void> {
    try {
      const detail = await this.bookingsRepo.getBookingDetail(
        String(summary.bookingId),
      );
      const { paymentUrl } =
        await this.adminBookingService.getConfirmationPaymentInfo(detail);
      summary.paymentUrl = paymentUrl;
    } catch (err) {
      this.logger.warn(
        'Could not resolve balance payment URL for my-bookings item',
        this.context,
        {
          bookingId: summary.bookingId,
          error: (err as Error)?.message,
        },
      );
      summary.paymentUrl = null;
    }
  }

  async createBooking(
    dto: CreateBookingDto,
    userId?: string,
  ): Promise<Booking> {
    this.logger.log('Creating booking', this.context, {
      guestId: dto.guestId,
      unitsCount: dto.units.length,
      userId,
    });
    const booking = await this.bookingsRepo.createBooking(dto, userId);

    // Send notification with booking details
    try {
      // Get full booking details including product and unit information
      const bookingDetail = await this.bookingsRepo.getBookingDetail(
        booking.bookingId,
      );

      if (
        bookingDetail &&
        bookingDetail.units &&
        bookingDetail.units.length > 0
      ) {
        // Get guest email from cart guest info (most reliable source)
        let guestEmail = '';
        let guestName = 'Guest';

        // Get from cart guest info
        if (bookingDetail.cartId) {
          try {
            const cartGuestInfo = await this.bookingsRepo[
              'cartGuestInfoRepo'
            ]?.findOne({
              where: { cartId: bookingDetail.cartId, isActive: true },
            });
            if (cartGuestInfo) {
              guestEmail = cartGuestInfo.email || '';
              guestName = cartGuestInfo.firstName || guestName;
            }
          } catch (error) {
            this.logger.warn(
              'Could not fetch cart guest info for notification',
              this.context,
              { cartId: bookingDetail.cartId },
            );
          }
        }

        // If no email found, try to get from guest entity
        if (!guestEmail && bookingDetail.guestId) {
          try {
            const guest = await this.bookingsRepo['guestRepo']?.findOne({
              where: { guestId: bookingDetail.guestId },
              relations: ['profile'],
            });
            if (guest) {
              guestEmail = guest.email || '';
              guestName =
                guest.profile?.firstName ||
                guest.email?.split('@')[0] ||
                'Guest';
            }
          } catch (error) {
            this.logger.warn(
              'Could not fetch guest info for notification',
              this.context,
              { guestId: bookingDetail.guestId },
            );
          }
        }

        // Send notification if we have an email
        if (guestEmail) {
          const notificationServiceUrl =
            this.config.get<string>('NOTIFICATION_URL') ||
            'http://localhost:9595';
          const adminEmailsRaw =
            this.config.get<string>('ADMIN_EMAIL') ||
            'sudhir@odyssey-resorts.com';
          const adminEmails = String(adminEmailsRaw)
            .split(/[;,]/g)
            .map((s) => s.trim())
            .filter(Boolean);

          // Format dates for display
          const formatDateForDisplay = (date: Date | string) => {
            if (!date) return 'N/A';
            const d = new Date(date);
            return d.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            });
          };

          const formatDateShort = (date: Date | string) => {
            if (!date) return 'N/A';
            const d = new Date(date);
            const day = d.getDate();
            const month = d.getMonth() + 1;
            const year = d.getFullYear();
            return `${day}/${month}/${year}`;
          };

          const checkInDateFormatted = bookingDetail.checkInDate
            ? formatDateForDisplay(bookingDetail.checkInDate)
            : '';
          const checkOutDateFormatted = bookingDetail.checkOutDate
            ? formatDateForDisplay(bookingDetail.checkOutDate)
            : '';
          const checkInDateShort = bookingDetail.checkInDate
            ? formatDateShort(bookingDetail.checkInDate)
            : '';
          const checkOutDateShort = bookingDetail.checkOutDate
            ? formatDateShort(bookingDetail.checkOutDate)
            : '';

          // Build units HTML
          let unitsHtml = '';
          bookingDetail.units.forEach((unit, index) => {
            const productName = unit.product?.name || 'Product';
            const unitName = unit.unit?.name || unit.unit?.unitCode || 'Unit';
            const startDate = unit.startDate
              ? formatDateForDisplay(unit.startDate)
              : 'N/A';
            const endDate = unit.endDate
              ? formatDateForDisplay(unit.endDate)
              : 'N/A';
            const guestsCount = unit.guestsCount || 0;
            const quantity = unit.quantity || 1;
            // Attribute per unit: adult, child, pet (order: adult, child, pet)
            const attr = unit.attribute ?? {};
            const attrParts: string[] = [];
            if (attr.adult != null) attrParts.push(`adult: ${attr.adult}`);
            if (attr.child != null) attrParts.push(`child: ${attr.child}`);
            if (attr.pet != null) attrParts.push(`pet: ${attr.pet}`);
            const attributeLine =
              attrParts.length > 0
                ? `<p style="margin: 8px 0; color: #555;"><strong>Guest Details:</strong> ${attrParts.join(', ')}</p>`
                : '';

            unitsHtml += `
              <div style="border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; margin-bottom: 15px; background-color: #ffffff;">
                <h3 style="color: #2c3e50; margin-top: 0; margin-bottom: 15px; font-size: 18px;">${productName}</h3>
                <p style="margin: 8px 0; color: #555;"><strong>Unit:</strong> ${unitName}</p>
                <p style="margin: 8px 0; color: #555;"><strong>Check-in Date:</strong> ${startDate}</p>
                <p style="margin: 8px 0; color: #555;"><strong>Check-out Date:</strong> ${endDate}</p>
                <p style="margin: 8px 0; color: #555;"><strong>Number of Guests:</strong> ${guestsCount}</p>
                <p style="margin: 8px 0; color: #555;"><strong>Quantity:</strong> ${quantity}</p>
                ${attributeLine}
              </div>
            `;
          });

          const notificationPayload = {
            to: [guestEmail],
            type: 'EMAIL',
            subject: 'Booking Confirmation - Booking #{{bookingCode}}',
            content: `
              <html>
                <head>
                  <meta charset="UTF-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333333; margin: 0; padding: 0; background-color: #f5f5f5;">
                  <div style="max-width: 600px; margin: 0 auto; padding: 0; background-color: #ffffff;">
                    <!-- Header -->
                    <div style="background-color: #ffffff; padding: 30px 20px; border-bottom: 1px solid #e0e0e0;">
                      <h1 style="color: #2c3e50; margin: 0; font-size: 28px; font-weight: 600;">Booking Confirmation</h1>
                    </div>
                    
                    <!-- Content -->
                    <div style="padding: 30px 20px;">
                      <p style="margin: 0 0 20px 0; font-size: 16px; color: #555555;">Hello {{guestName}},</p>
                      <p style="margin: 0 0 25px 0; font-size: 16px; color: #555555;">Your booking has been confirmed! Here are the details:</p>
                      
                      <!-- Booking Summary Box -->
                      <div style="background-color: #f8f9fa; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; margin: 25px 0;">
                        <p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Booking Code:</strong> <span style="color: #555555;">{{bookingCode}}</span></p>
                        <p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Status:</strong> <span style="color: #555555;">{{bookingStatus}}</span></p>
                        <p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Total Amount:</strong> <span style="color: #555555;">{{currency}} {{totalAmount}}</span></p>
                        <p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Total Guests:</strong> <span style="color: #555555;">{{totalGuests}}</span></p>
                        ${
                          checkInDateFormatted
                            ? `<p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Check-in Date:</strong> <span style="color: #555555;">${checkInDateShort}</span></p>`
                            : ''
                        }
                        ${
                          checkOutDateFormatted
                            ? `<p style="margin: 10px 0; font-size: 15px; color: #333333;"><strong style="color: #2c3e50;">Check-out Date:</strong> <span style="color: #555555;">${checkOutDateShort}</span></p>`
                            : ''
                        }
                      </div>

                      <!-- Booking Details Section -->
                      <h2 style="color: #2c3e50; margin: 30px 0 20px 0; font-size: 20px; font-weight: 600;">Booking Details:</h2>
                      ${unitsHtml}

                      ${
                        bookingDetail.specialRequests
                          ? `<div style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 15px; margin: 25px 0;">
                               <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 600; color: #856404;"><strong>Special Requests:</strong></p>
                               <p style="margin: 0; font-size: 15px; color: #856404;">${bookingDetail.specialRequests}</p>
                             </div>`
                          : ''
                      }

                      <p style="margin: 30px 0 20px 0; font-size: 16px; color: #555555;">Thank you for your booking! We look forward to serving you.</p>
                      
                      <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">
                        <p style="margin: 0; font-size: 14px; color: #888888;">Best regards,<br>The AOAP Team</p>
                      </div>
                    </div>
                  </div>
                </body>
              </html>
            `,
            keywords: {
              guestName: guestName,
              bookingCode: bookingDetail.bookingCode || booking.bookingId,
              bookingStatus: bookingDetail.status || 'CONFIRMED',
              totalAmount: bookingDetail.totalAmount?.toFixed(2) || '0.00',
              currency: dto.currency || 'USD',
              totalGuests: bookingDetail.totalGuests || 0,
            },
          };
          const adminNotificationPayload =
            adminEmails.length > 0
              ? {
                  ...notificationPayload,
                  to: adminEmails,
                }
              : null;

          this.logger.log(
            'Sending booking confirmation notification in background...',
            this.context,
            { email: guestEmail, bookingCode: bookingDetail.bookingCode },
          );

          // Fire and forget - send notification in background
          axios
            .post(
              `${notificationServiceUrl}/api/notification/send`,
              notificationPayload,
              {
                timeout: 10000,
                headers: {
                  'Content-Type': 'application/json',
                },
              },
            )
            .then((response) => {
              this.logger.log(
                'Booking confirmation notification sent successfully',
                this.context,
                {
                  email: guestEmail,
                  bookingCode: bookingDetail.bookingCode,
                  response: response.data,
                },
              );
            })
            .catch((error: any) => {
              const errorCode = error.code || error.response?.status;
              const isConnectionError =
                errorCode === 'ECONNREFUSED' ||
                errorCode === 'ETIMEDOUT' ||
                errorCode === 'ENOTFOUND' ||
                errorCode === 'ECONNABORTED';

              const errorMessage = isConnectionError
                ? `Notification service unavailable or timed out at ${notificationServiceUrl}. Please ensure the notification service is running and responsive.`
                : error.response?.data?.message ||
                  error.message ||
                  'Unknown error';

              this.logger.error(
                'Booking confirmation notification failed in background',
                error.stack || error.message,
                this.context,
                {
                  email: guestEmail,
                  bookingCode: bookingDetail.bookingCode,
                  url: `${notificationServiceUrl}/api/notification/send`,
                  status: error.response?.status,
                  statusText: error.response?.statusText,
                  errorMessage: errorMessage,
                  errorCode: errorCode,
                  suggestion: isConnectionError
                    ? 'Make sure notification service is running on port 9595 and is not overloaded.'
                    : undefined,
                },
              );
            });

          if (adminNotificationPayload) {
            axios
              .post(
                `${notificationServiceUrl}/api/notification/send`,
                adminNotificationPayload,
                {
                  timeout: 10000,
                  headers: {
                    'Content-Type': 'application/json',
                  },
                },
              )
              .then((response) => {
                this.logger.log(
                  'Admin booking confirmation notification sent successfully',
                  this.context,
                  {
                    emails: adminEmails,
                    bookingCode: bookingDetail.bookingCode,
                    response: response.data,
                  },
                );
              })
              .catch((error: any) => {
                this.logger.error(
                  'Failed to send admin booking confirmation notification',
                  error.stack || error.message,
                  this.context,
                  {
                    emails: adminEmails,
                    bookingCode: bookingDetail.bookingCode,
                    error: error.message,
                  },
                );
              });
          }
        }
      }
    } catch (error) {
      // Log error but don't fail the booking creation
      this.logger.warn(
        'Failed to send booking confirmation notification',
        this.context,
        {
          bookingId: booking.bookingId,
          error: error.message,
        },
      );
    }

    return booking;
  }

  async processPayment(
    dto: ProcessPaymentDto,
    userId?: string,
  ): Promise<PaymentResponseDto> {
    this.logger.log('Processing payment', this.context, {
      bookingCode: dto.bookingCode,
      paymentOption: dto.paymentOption,
      userId,
    });

    const result = await this.paymentRepo.processPayment(dto, userId);

    // trigger only on completed+fully settled payment
    const shouldAssignFood =
      String(result.status).toUpperCase() === BookingStatusEnum.CONFIRMED &&
      Number(result.remainingBalance || 0) <= 0 &&
      !!result.bookingId;

    if (shouldAssignFood) {
      try {
        await this.activitiesRepo.assignFoodActivityToBooking({
          bookingId: String(result.bookingId),
          createdBy: userId || 'system',
        });

        this.logger.log('Auto food assignment completed', this.context, {
          bookingId: result.bookingId,
        });
      } catch (error) {
        // keep payment success unaffected
        this.logger.error(
          'Auto food assignment failed after payment success',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { bookingId: result.bookingId },
        );
      }
    }

    const paymentCompleted =
      String(result.status || '').toUpperCase() ===
      String(PaymentStatusEnum.COMPLETED).toUpperCase();
    const fullyPaid = Number(result.remainingBalance || 0) <= 0.5;

    if (paymentCompleted && result.bookingId) {
      try {
        const bookingDetail = await this.bookingsRepo.getBookingDetail(
          String(result.bookingId),
        );

        if (bookingDetail?.cartId) {
          void this.cartRepo
            .hardDeleteCartById(String(bookingDetail.cartId))
            .then((purgeResult) => {
              if (purgeResult.deleted) {
                this.logger.log(
                  'Cart hard-deleted in background after payment',
                  this.context,
                  {
                    bookingId: result.bookingId,
                    cartId: bookingDetail.cartId,
                  },
                );
              }
            })
            .catch((error: unknown) => {
              this.logger.error(
                'Failed to hard-delete cart in background after payment',
                error instanceof Error ? error.stack : String(error),
                this.context,
                {
                  bookingId: result.bookingId,
                  cartId: bookingDetail.cartId,
                },
              );
            });
        }

        if (fullyPaid) {
          const guestEmail =
            bookingDetail?.guest?.email ||
            (bookingDetail as { guestEmail?: string })?.guestEmail ||
            '';
          const guestName = resolveGuestNameFromBookingDetail(
            bookingDetail as BookingDetailLike,
            guestEmail,
          );

          sendBookingSlackNotificationInBackground({
            config: this.config,
            logger: this.logger,
            context: this.context,
            bookingDetail: bookingDetail as BookingDetailLike,
            guestEmail,
            guestName,
            logContext: {
              source: 'processPayment',
              bookingCode: dto.bookingCode,
            },
          });
        }
      } catch (error) {
        this.logger.warn('Could not load booking after payment', this.context, {
          bookingId: result.bookingId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }

  async getBookingPayments(bookingId: string) {
    this.logger.log('Fetching booking payments', this.context, { bookingId });
    return this.paymentRepo.getBookingPayments(bookingId);
  }

  async getBookingDetail(bookingId: string): Promise<BookingDetailDto> {
    this.logger.log('Fetching booking details', this.context, { bookingId });
    return this.bookingsRepo.getBookingDetail(bookingId);
  }

  async getBookingDetailByCartId(cartId: string): Promise<BookingDetailDto> {
    this.logger.log('Fetching booking details by cartId', this.context, {
      cartId,
    });
    return this.bookingsRepo.getBookingDetailByCartId(cartId);
  }

  async getBookingDetailByCode(bookingCode: string): Promise<BookingDetailDto> {
    this.logger.log('Fetching booking details by code', this.context, {
      bookingCode,
    });
    return this.bookingsRepo.getBookingDetailByCode(bookingCode);
  }

  /**
   * Booking detail by code or ID with partial-payment fields for the public GET
   * /booking/:identifier response (paidAmount + Stripe balance checkout URL).
   */
  async getBookingDetailByIdentifier(identifier: string): Promise<
    BookingDetailDto & {
      paidAmount: number;
      paymentType: 'partial' | 'full';
      paymentUrl?: string | null;
      partialPaymentUrl?: string | null;
    }
  > {
    const isBookingCode = /^[A-Z0-9]{6}$/i.test(identifier);
    const detail = isBookingCode
      ? await this.getBookingDetailByCode(identifier)
      : await this.getBookingDetail(identifier);

    const { totalPaid } = resolveBookingPaymentTotals(detail);
    const { paymentType, paymentUrl } =
      await this.adminBookingService.getConfirmationPaymentInfo(detail);

    const enriched = {
      ...detail,
      paidAmount: totalPaid,
      paymentType,
    } as BookingDetailDto & {
      paidAmount: number;
      paymentType: 'partial' | 'full';
      paymentUrl?: string | null;
      partialPaymentUrl?: string | null;
    };

    if (paymentUrl) {
      enriched.paymentUrl = paymentUrl;
      enriched.partialPaymentUrl = paymentUrl;
    }

    return enriched;
  }

  /**
   * Message and top-level status based on booking / payment state.
   */
  private resolveConfirmationStatusAndMessage(detail: BookingDetailDto): {
    responseStatus: 'success' | 'warning';
    message?: string;
  } {
    const bookingStatus = String(detail.status ?? '').toUpperCase();

    if (bookingStatus === BookingStatusEnum.CONFIRMED) {
      return { responseStatus: 'success' };
    }

    if (bookingStatus === BookingStatusEnum.PARTIALLY_CONFIRMED) {
      return {
        responseStatus: 'success',
        message:
          'Partial payment received. Please complete the remaining balance to confirm your booking.',
      };
    }

    const payments = detail.payments ?? [];
    const sorted = [...payments].sort(
      (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
    );
    const latest = sorted[0];
    if (latest) {
      const s = String(latest.status ?? '').toUpperCase();
      if (s === 'PENDING') {
        return {
          responseStatus: 'warning',
          message:
            'Your payment is still pending. Booking confirmation will be available once payment completes successfully.',
        };
      }
      if (s === 'FAILED') {
        return {
          responseStatus: 'warning',
          message:
            'Payment was unsuccessful. Please complete payment to view your booking confirmation.',
        };
      }
    }

    if (bookingStatus === BookingStatusEnum.PENDING) {
      return {
        responseStatus: 'warning',
        message:
          'Payment is pending. Please complete payment to confirm your booking.',
      };
    }

    return { responseStatus: 'success' };
  }

  private buildConfirmationResponse(params: {
    responseStatus: 'success' | 'warning';
    message?: string;
    paymentType: 'partial' | 'full';
    paymentUrl: string | null;
    data: BookingDetailDto;
  }): BookingConfirmationDetailsResponse {
    const { responseStatus, message, paymentType, paymentUrl, data } = params;
    if (message) {
      return { status: responseStatus, message, paymentType, paymentUrl, data };
    }
    return { status: responseStatus, paymentType, paymentUrl, data };
  }

  private async prepareConfirmationDetail(
    detail: BookingDetailDto,
  ): Promise<BookingDetailDto> {
    const cleanedDetail = removeAuditFields(detail, [
      'isActive',
      'createdAt',
      'updatedAt',
      'createdBy',
      'updatedBy',
    ]) as BookingDetailDto;

    try {
      cleanedDetail.bookingRequests =
        await this.bookingRequestsRepo.getSpecialBookingRequestsByBookingId(
          String(detail.bookingId),
        );
    } catch (err) {
      this.logger.warn(
        'Could not load booking requests for confirmation details',
        this.context,
        { bookingId: detail.bookingId, error: (err as Error)?.message },
      );
      cleanedDetail.bookingRequests = [];
    }

    return cleanedDetail;
  }

  private async buildConfirmationPaymentFields(
    detail: BookingDetailDto,
  ): Promise<{ paymentType: 'partial' | 'full'; paymentUrl: string | null }> {
    return this.adminBookingService.getConfirmationPaymentInfo(detail);
  }

  async getBookingConfirmationDetails(
    bookingIdOrCode: string,
  ): Promise<BookingConfirmationDetailsResponse> {
    const raw = String(bookingIdOrCode ?? '').trim();
    if (!raw) {
      return {
        status: 'warning',
        message: 'No such booking details available',
      };
    }

    const isBookingCode = /^[A-Z0-9]{6}$/i.test(raw);

    let detail: BookingDetailDto;
    try {
      detail = isBookingCode
        ? await this.bookingsRepo.getBookingDetailByCode(raw)
        : await this.bookingsRepo.getBookingDetail(raw);
    } catch {
      return {
        status: 'warning',
        message: 'No such booking details available',
      };
    }

    if (detail.isActive !== true) {
      return {
        status: 'warning',
        message: 'No such booking details available',
      };
    }

    const cleanedDetail = await this.prepareConfirmationDetail(detail);
    const { paymentType, paymentUrl } =
      await this.buildConfirmationPaymentFields(cleanedDetail);
    const { responseStatus, message } =
      this.resolveConfirmationStatusAndMessage(detail);

    return this.buildConfirmationResponse({
      responseStatus,
      message,
      paymentType,
      paymentUrl,
      data: cleanedDetail,
    });
  }

  /**
   * When a guest is authenticated, they must own the booking to download an invoice.
   * Not used for anonymous requests (e.g. link from email without session).
   */
  async assertGuestCanAccessInvoice(
    guestId: string,
    bookingIdOrCode: string,
  ): Promise<void> {
    const raw = String(bookingIdOrCode ?? '').trim();
    if (!raw) {
      throw new BadRequestException('Booking id or booking code is required');
    }

    const isBookingCode = /^[A-Z0-9]{6}$/i.test(raw);
    const detail = isBookingCode
      ? await this.bookingsRepo.getBookingDetailByCode(raw)
      : await this.bookingsRepo.getBookingDetail(raw);

    if (String(detail.guestId) !== String(guestId)) {
      throw new ForbiddenException(
        'You do not have access to this booking invoice',
      );
    }
  }

  async generateLockCodeForBooking(bookingCode: string): Promise<{
    bookingCode: string;
    units: { bookingUnitId: string; lockCode: string }[];
  }> {
    this.logger.log('Generating lock code for booking', this.context, {
      bookingCode,
    });
    return (this.bookingsRepo as any).generateLockCodeForBooking(bookingCode);
  }

  /**
   * Active + upcoming bookings for a guest — lightweight booking-code list.
   * Active = check-in on/before today and check-out today or later.
   * Upcoming = check-in after today. Past check-out dates are excluded.
   */
  async getActiveUpcomingBookingCodesForGuest(
    guestId: number | string,
  ): Promise<{
    guestId: string;
    active: Array<{
      bookingId: number;
      bookingCode?: string;
      status: string;
      checkInDate: string | null;
      checkOutDate: string | null;
    }>;
    upcoming: Array<{
      bookingId: number;
      bookingCode?: string;
      status: string;
      checkInDate: string | null;
      checkOutDate: string | null;
    }>;
  }> {
    const result = await this.bookingsRepo.getUserBookings(guestId, {
      filter: 'all',
    });
    const today = parseCalendarDate(new Date());
    const toEntry = (b: {
      bookingId: number;
      bookingCode?: string;
      status: string;
      checkInDate: unknown;
      checkOutDate: unknown;
    }) => {
      const code = String(b.bookingCode ?? '').trim();
      if (!code) return null;

      const checkIn = parseCalendarDate(b.checkInDate as Date | string);
      const checkOut = parseCalendarDate(b.checkOutDate as Date | string);
      if (!checkIn || !checkOut || !today) return null;

      if (checkOut.getTime() < today.getTime()) {
        return null;
      }

      return {
        bookingId: b.bookingId,
        bookingCode: code,
        status: b.status,
        checkInDate: toYmd(checkIn),
        checkOutDate: toYmd(checkOut),
      };
    };
    const mapWithCode = (
      list: Array<{
        bookingId: number;
        bookingCode?: string;
        status: string;
        checkInDate: unknown;
        checkOutDate: unknown;
      }>,
    ) =>
      list
        .map(toEntry)
        .filter((row): row is NonNullable<typeof row> => row != null);

    const active = mapWithCode(result.active ?? []).filter((row) => {
      const checkIn = parseCalendarDate(row.checkInDate);
      return (
        checkIn != null && today != null && checkIn.getTime() <= today.getTime()
      );
    });
    const upcomingFromRepo = mapWithCode(result.upcoming ?? []);
    const upcoming = upcomingFromRepo.filter((row) => {
      const checkIn = parseCalendarDate(row.checkInDate);
      return (
        checkIn != null && today != null && checkIn.getTime() > today.getTime()
      );
    });

    return {
      guestId: String(guestId),
      active,
      upcoming,
    };
  }

  async getUserCurrentBooking(guestId: string) {
    this.logger.log('Fetching guest current booking...', this.context, {
      guestId,
    });

    const data = await this.bookingsRepo.getUserCurrentBooking(guestId);

    this.logger.log('Fetched guest current booking successfully', this.context);

    return {
      success: true,
      message: 'Fetched guest current booking successfully',
      data,
    };
  }

  getBookingExportProfile({
    filePrefix,
    title,
  }: {
    filePrefix?: string;
    title?: string;
  }): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: [],
      excludePrefixes: ['_'],
      excludeSuffixes: ['By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix,
      title,
    };
  }

  async exportBookingList(query: BookingListFilterDto, body: ExportRequestDto) {
    const opts = this.getBookingExportProfile({
      filePrefix: 'bookings_export',
      title: 'Bookings Export Report',
    });

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.getAdminBookings(query),
    });

    return payload;
  }
}
