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

    const submittedAt = bookingRequest.createdAt
      ? new Date(bookingRequest.createdAt).toLocaleString('en-US', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      : new Date().toLocaleString('en-US', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        });

    const keywords: Record<string, string> = {
      firstName,
      guestEmail: guestEmail || '—',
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
      submittedAt,
    };

    const adminHtml = this.buildAdminBookingRequestEmailHtml();
    const clientHtml = this.buildClientBookingRequestEmailHtml();

    /** Client acknowledgement only — no request field details (see contact acknowledgement). */
    const clientKeywords: Record<string, string> = {
      firstName,
      bookingCode: bookingCode || 'your reservation',
      submittedAt,
    };

    const adminSubject = `New booking special request #— ${bookingCode || 'booking'}`;
    const clientSubject = 'We have received your special request submission';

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
            keywords: clientKeywords,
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

  /** Shared details table (keyword placeholders replaced by notification service). */
  private buildBookingRequestDetailsTable(): string {
    return `
    <table style="width:100%; border-collapse:collapse; margin:0;">
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;">
          Guest:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>{{firstName}}</strong><br />
          <span style="font-size:14px; color:#6c757d;">{{guestEmail}}</span>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Booking code:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>{{bookingCode}}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Request #:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          #{{bookingRequestId}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Status:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#e8f4fd; color:#212529;">
          {{status}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Subject:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{subject}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Message:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{message}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Early arrival:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{earlyArrival}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Special occasion:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{specialOccasion}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Dietary specifications:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{dietary}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          IATA #:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{iata}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Estimated arrival:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          {{eta}}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Memorable stay request:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#fff3cd; border-left:4px solid #ffc107; color:#212529;">
          {{memorableStay}}
        </td>
      </tr>
    </table>`;
  }

  /** Admin notification HTML (matches contact / expert-advice layout). */
  private buildAdminBookingRequestEmailHtml(): string {
    const detailsTable = this.buildBookingRequestDetailsTable();
    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Booking Request — Special Requests</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      A guest submitted special requests for their reservation. Review the details below.
    </p>
  </div>

  <div style="padding:30px;">
    ${detailsTable}

    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: {{submittedAt}}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated internal notification. Please review and update the booking in the admin panel.
      </p>
    </div>
  </div>

</div>`;
  }

  /** Guest acknowledgement — simple message only, no request details (like contact us). */
  private buildClientBookingRequestEmailHtml(): string {
    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Thank you for your special request</h2>
  </div>

  <div style="padding:30px; font-size:15px;">
    <p style="margin:0 0 15px 0;">Dear {{firstName}},</p>

    <p style="margin:0 0 10px 0;">
      Thank you for submitting special requests for your reservation <strong>{{bookingCode}}</strong>.
    </p>

    <p style="margin:0 0 10px 0;">
      We have received your preferences and our team will review them. We will do our best to accommodate
      your requests before your stay and will reach out if we need any additional information.
    </p>

    <p style="margin:0 0 20px 0;">
      If your request is urgent or you need to make changes, please contact us through the phone number
      or email listed on our website.
    </p>

    <p style="margin:0 0 8px 0;">
      Warm regards,<br />
      <strong>The AOAP Team</strong>
    </p>

    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: {{submittedAt}}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated acknowledgement confirming we have received your special request.
      </p>
    </div>
  </div>

</div>`;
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
