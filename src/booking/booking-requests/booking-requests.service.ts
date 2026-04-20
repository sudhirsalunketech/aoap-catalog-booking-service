import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingRequest,
  BookingRequestListFilterDto,
  BookingRequestRaiseType,
  BookingRequestsRepo,
  BookingRequestStatus,
  CreateBookingRequestNestedDto,
  CreateBookingRequestDto,
  GuestsRepo,
  NotificationSendTypeEnum,
  UpdateBookingRequestNestedDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class BookingRequestsService {
  private readonly context = BookingRequestsService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly bookingRequestsRepo: BookingRequestsRepo,
    private readonly guestsRepo: GuestsRepo,
    private readonly config: ConfigService,
  ) {}

  /**
   * Create a new booking request from nested payload.
   */
  async create(dto: CreateBookingRequestNestedDto): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Creating booking request', this.context, dto);

    const special =
      dto.bookingRequest ||
      ({} as CreateBookingRequestNestedDto['bookingRequest']);

    // Map nested POST body into the booking_request_master schema.
    const requestData: CreateBookingRequestDto = {
      bookingId: dto.bookingId,
      bookingRequestSubject: 'Special Request',
      bookingRequestMessage:
        special.specialRequestMemorableStay ||
        'Special request submitted by guest',
      bookingRequestStatus: BookingRequestStatus.SUBMITTED,
      bookingRequestRaiseType: BookingRequestRaiseType.GUEST,
      specialRequestEarlyArrival: special.specialRequestEarlyArrival,
      specialRequestSpecialOccasion: special.specialRequestSpecialOccasion,
      specialRequestDietary: special.specialRequestDietary,
      specialRequestIataNumber: special.specialRequestIataNumber,
      specialRequestEstimatedArrivalTime:
        special.specialRequestEstimatedArrivalTime,
      specialRequestMemorableStay: special.specialRequestMemorableStay,
    };

    const bookingRequest =
      await this.bookingRequestsRepo.createBookingRequest(requestData);

    this.logger.log(
      `Booking request created successfully with ID: ${bookingRequest.bookingRequestId}`,
      this.context,
    );

    // Fire-and-forget: notification service emails to guest + admin
    this.sendBookingRequestSubmitNotifications(bookingRequest, {
      memorableStayRequest: special.specialRequestMemorableStay,
      estimatedArrivalTimeText: special.specialRequestEstimatedArrivalTime,
    }).catch((error) =>
      this.logger.warn(
        'Failed to send booking request notifications (guest/admin)',
        this.context,
        { error: (error as any)?.message },
      ),
    );

    return {
      success: true,
      data: bookingRequest,
      message: 'Booking request created successfully',
    };
  }

  /**
   * After submit: send HTML emails via notification service to the guest (client) and admin.
   * Pattern aligned with {@link GuestsService} profile / account notifications.
   */
  private async sendBookingRequestSubmitNotifications(
    bookingRequest: BookingRequest,
    extras?: {
      memorableStayRequest?: string;
      estimatedArrivalTimeText?: string;
    },
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || 'admin@example.com';

    const { guestId, bookingCode } =
      await this.bookingRequestsRepo.getBookingGuestIdAndCode(
        bookingRequest.bookingId,
      );

    let guestEmail: string | null = null;
    let firstName = 'Guest';
    if (guestId) {
      const guest = await this.guestsRepo.validateUserById(guestId);
      if (guest?.email) {
        guestEmail = guest.email;
        firstName =
          [guest.profile?.firstName, guest.profile?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim() ||
          guest.profile?.firstName ||
          'Guest';
      }
    }

    const etaDisplay =
      extras?.estimatedArrivalTimeText?.trim() ||
      (bookingRequest.specialRequestEstimatedArrival
        ? bookingRequest.specialRequestEstimatedArrival.toISOString()
        : '');

    const keywords: Record<string, string> = {
      firstName,
      bookingCode: bookingCode || '—',
      bookingRequestId: String(bookingRequest.bookingRequestId),
      bookingId: String(bookingRequest.bookingId),
      subject: bookingRequest.bookingRequestSubject,
      message: bookingRequest.bookingRequestMessage || '—',
      status: String(bookingRequest.bookingRequestStatus),
      raisedBy: bookingRequest.bookingRequestRaiseBy || '—',
      raiseType: String(bookingRequest.bookingRequestRaiseType),
      earlyArrival: bookingRequest.specialRequestEarlyArrival ? 'Yes' : 'No',
      specialOccasion: bookingRequest.specialRequestSpecialOccasion
        ? 'Yes'
        : 'No',
      dietary: bookingRequest.specialRequestDietary ? 'Yes' : 'No',
      iata: bookingRequest.specialRequestIataNumber || '—',
      eta: etaDisplay || '—',
      memorableStay: extras?.memorableStayRequest?.trim() || '—',
    };

    const requestDetailsList = `
            <ul style="margin: 12px 0; padding-left: 20px;">
              <li><strong>Booking code:</strong> {{bookingCode}}</li>
              <li><strong>Booking request #:</strong> {{bookingRequestId}}</li>
              <li><strong>Subject:</strong> {{subject}}</li>
              <li><strong>Message:</strong> {{message}}</li>
              <li><strong>Early arrival:</strong> {{earlyArrival}}</li>
              <li><strong>Special occasion:</strong> {{specialOccasion}}</li>
              <li><strong>Dietary specifications:</strong> {{dietary}}</li>
              <li><strong>IATA #:</strong> {{iata}}</li>
              <li><strong>Estimated arrival:</strong> {{eta}}</li>
              <li><strong>What would make your stay memorable:</strong> {{memorableStay}}</li>
            </ul>`;

    const adminHtml = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2 style="color: #2c3e50;">New booking request — special requests</h2>
            <p>A guest submitted a booking request with the following details.</p>
            ${requestDetailsList}
            <p style="font-size: 12px; color: #777;">Internal notification — automated message.</p>
          </div>
        </body>
      </html>
    `;

    const clientHtml = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2 style="color: #2c3e50;">We received your special requests</h2>
            <p>Hello {{firstName}},</p>
            <p>Thank you for sharing your preferences for reservation <strong>{{bookingCode}}</strong>. Below is a copy of what we received (reference <strong>#{{bookingRequestId}}</strong>).</p>
            ${requestDetailsList}
            <p>Our team will do their best to accommodate your requests. If anything changes, please contact us.</p>
            <p>Best regards,<br/>The AOAP Team</p>
            <p style="font-size: 12px; color: #777;">This is an automated confirmation — please do not reply directly to this email if you need support; use our contact channels instead.</p>
          </div>
        </body>
      </html>
    `;

    const adminSubject = `New booking request #${bookingRequest.bookingRequestId} — ${bookingCode || 'booking'}`;
    const clientSubject = `We received your special requests — ${bookingCode || 'your stay'}`;

    const baseHeaders = {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    };

    const tasks: Promise<unknown>[] = [];

    if (guestEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [guestEmail],
            type: 'EMAIL',
            subject: clientSubject,
            content: clientHtml,
            keywords,
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.CLIENT,
          },
          baseHeaders,
        ),
      );
    } else {
      this.logger.warn(
        'No guest email for booking; skipping client notification',
        this.context,
        { bookingId: bookingRequest.bookingId },
      );
    }

    if (adminEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            type: 'EMAIL',
            subject: adminSubject,
            content: adminHtml,
            keywords,
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          baseHeaders,
        ),
      );
    } else {
      this.logger.warn(
        'ADMIN_EMAIL not configured, skipping admin booking request notification',
        this.context,
      );
    }

    if (tasks.length === 0) {
      return;
    }

    this.logger.log(
      'Sending booking request notifications via notification service',
      this.context,
      {
        bookingRequestId: bookingRequest.bookingRequestId,
        guestEmail: guestEmail ?? null,
        adminEmail: adminEmail || null,
      },
    );

    await Promise.all(tasks);
  }

  /**
   * Find all booking requests with filters and pagination
   */
  async findAll(filters: BookingRequestListFilterDto): Promise<{
    data: BookingRequest[];
    total: number;
    page: number;
    limit: number;
  }> {
    this.logger.log('Finding all booking requests', this.context, filters);

    const result = await this.bookingRequestsRepo.getBookingRequests(filters);

    this.logger.log(
      `Fetched ${result.data.length} booking requests (total=${result.total})`,
      this.context,
    );

    return result;
  }

  /**
   * Find a single booking request by ID
   */
  async findOne(id: string): Promise<BookingRequest> {
    this.logger.log('Finding booking request by ID', this.context, { id });

    const bookingRequest =
      await this.bookingRequestsRepo.getBookingRequestById(id);

    this.logger.log(
      `Booking request found successfully with ID: ${id}`,
      this.context,
    );

    return bookingRequest;
  }

  /**
   * Update a booking request (nested body: `bookingId` + `bookingRequest`).
   */
  async update(
    id: string,
    dto: UpdateBookingRequestNestedDto,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Updating booking request', this.context, { id, dto });

    const existing = await this.bookingRequestsRepo.getBookingRequestById(id);

    if (existing.bookingId !== dto.bookingId) {
      throw new BadRequestException(
        `bookingId in body (${dto.bookingId}) does not match this booking request (expected ${existing.bookingId})`,
      );
    }

    const updatedRequest = await this.bookingRequestsRepo.updateBookingRequest(
      id,
      dto.bookingRequest,
    );

    this.logger.log(
      `Booking request updated successfully with ID: ${id}`,
      this.context,
    );

    return {
      success: true,
      data: updatedRequest,
      message: 'Booking request updated successfully',
    };
  }

  /**
   * Delete a booking request
   */
  async remove(id: string): Promise<{
    success: boolean;
    message: string;
  }> {
    this.logger.warn('Deleting booking request', this.context, { id });

    // Verify the booking request exists before deleting
    await this.bookingRequestsRepo.getBookingRequestById(id);

    await this.bookingRequestsRepo.deleteBookingRequest(id);

    this.logger.log(
      `Booking request deleted successfully with ID: ${id}`,
      this.context,
    );

    return {
      success: true,
      message: 'Booking request deleted successfully',
    };
  }

  /**
   * Get booking requests by guest ID
   */
  async findByGuestId(guestId: string): Promise<BookingRequest[]> {
    this.logger.log('Finding booking requests by guest ID', this.context, {
      guestId,
    });

    const requests =
      await this.bookingRequestsRepo.getBookingRequestsByGuestId(guestId);

    this.logger.log(
      `Found ${requests.length} booking requests for guest ${guestId}`,
      this.context,
    );

    return requests;
  }

  /**
   * Get booking requests by booking ID
   */
  async findByBookingId(bookingId: string): Promise<BookingRequest[]> {
    this.logger.log('Finding booking requests by booking ID', this.context, {
      bookingId,
    });

    const requests =
      await this.bookingRequestsRepo.getBookingRequestsByBookingId(bookingId);

    this.logger.log(
      `Found ${requests.length} booking requests for booking ${bookingId}`,
      this.context,
    );

    return requests;
  }
}
