import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { concernConfig } from '@/config/config';
import {
  GroupBookingInquiryRepo,
  SubmitGroupBookingInquiryDto,
  SubmitGroupBookingInquiryResponseDto,
  FilterGroupBookingInquiryDto,
  WinstonLogger,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

/** Dedupe window: skip sending a second notification for the same submission within this period (ms). */
const NOTIFICATION_DEDUPE_MS = 120_000; // 2 minutes

@Injectable()
export class GroupBookingService {
  private readonly context = GroupBookingService.name;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;
  /** Keys that have already triggered a notification recently (key -> timestamp). Prevents double-send on duplicate requests. */
  private readonly notificationSentKeys = new Map<string, number>();

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly groupBookingInquiryRepo: GroupBookingInquiryRepo,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      concernConfig.connectorServiceUrl;
  }

  async submitGroupBookingInquiry(
    dto: SubmitGroupBookingInquiryDto,
  ): Promise<SubmitGroupBookingInquiryResponseDto> {
    this.logger.log(
      'Processing group booking inquiry submission...',
      this.context,
      {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phoneNo: dto.phoneNo,
        eventType: dto.eventType,
      },
    );

    try {
      // Save to database
      const inquiry =
        await this.groupBookingInquiryRepo.submitGroupBookingInquiry(dto);

      const response: SubmitGroupBookingInquiryResponseDto = {
        success: true,
        message: 'Thank you for your inquiry! We will get back to you soon.',
        submittedAt: inquiry.createdAt.toISOString(),
      };

      this.logger.log(
        'Group booking inquiry submission processed successfully',
        this.context,
        {
          submittedAt: response.submittedAt,
          inquiryId: inquiry.inquiryId,
          email: inquiry.email,
        },
      );

      // Send email notification to admin in background (fire and forget); dedupe to avoid 2 emails on double-submit
      this.sendAdminNotification(dto, inquiry.inquiryId).catch((error) => {
        this.logger.error(
          'Failed to send admin notification email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { inquiry: dto },
        );
      });

      // Send acknowledgement email to client in background (fire and forget)
      this.sendClientNotification(dto).catch((error) => {
        this.logger.error(
          'Failed to send group booking acknowledgement email to client',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { inquiry: dto },
        );
      });

      // Sync group booking inquiry to connector (GoHighLevel) in background; on success set is_sync=true, on failure log only
      this.syncGroupBookingToConnector({
        ...inquiry,
        companyName: inquiry.companyName ?? undefined,
      }).catch((error) => {
        this.logger.error(
          'Group booking connector sync failed (is_sync not updated)',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { inquiryId: inquiry.inquiryId, email: inquiry.email },
        );
      });

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process group booking inquiry submission',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { inquiry: dto },
      );
      throw error;
    }
  }

  /**
   * Get all group booking inquiries (admin only)
   */
  async getAllInquiries(): Promise<any[]> {
    try {
      const inquiries = await this.groupBookingInquiryRepo.findAll();
      return inquiries.map((inquiry) => ({
        inquiryId: inquiry.inquiryId,
        firstName: inquiry.firstName,
        lastName: inquiry.lastName,
        phoneNo: inquiry.phoneNo,
        email: inquiry.email,
        companyName: inquiry.companyName,
        title: inquiry.title,
        startDate: inquiry.startDate,
        endDate: inquiry.endDate,
        adultGuests: inquiry.adultGuests,
        childrenGuests: inquiry.childrenGuests,
        eventType: inquiry.eventType,
        interestedActivities: inquiry.interestedActivities,
        eventDescription: inquiry.eventDescription,
        requestType: inquiry.requestType,
        isSync: inquiry.isSync,
        status: inquiry.status,
        isActive: inquiry.isActive,
        createdAt: inquiry.createdAt.toISOString(),
        updatedAt: inquiry.updatedAt.toISOString(),
      }));
    } catch (error) {
      this.logger.error(
        'Failed to read group booking inquiries from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      return [];
    }
  }

  /**
   * Get group booking inquiries with filters and pagination
   */
  async getInquiriesWithFilters(
    filterDto: FilterGroupBookingInquiryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
  }> {
    try {
      const result =
        await this.groupBookingInquiryRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((inquiry) => ({
          inquiryId: inquiry.inquiryId,
          firstName: inquiry.firstName,
          lastName: inquiry.lastName,
          phoneNo: inquiry.phoneNo,
          email: inquiry.email,
          companyName: inquiry.companyName,
          title: inquiry.title,
          startDate: inquiry.startDate
            ? inquiry.startDate.toISOString().split('T')[0]
            : null,
          endDate: inquiry.endDate
            ? inquiry.endDate.toISOString().split('T')[0]
            : null,
          adultGuests: inquiry.adultGuests,
          childrenGuests: inquiry.childrenGuests,
          eventType: inquiry.eventType,
          interestedActivities: inquiry.interestedActivities,
          eventDescription: inquiry.eventDescription,
          requestType: inquiry.requestType,
          isSync: inquiry.isSync,
          status: inquiry.status,
          isActive: inquiry.isActive,
          createdAt: inquiry.createdAt.toISOString(),
          updatedAt: inquiry.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read group booking inquiries with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }

  /**
   * Send email notification to admin in background.
   * Uses inquiryId to dedupe: only one email per inquiry even if the endpoint is called twice (e.g. double-submit).
   */
  private async sendAdminNotification(
    dto: SubmitGroupBookingInquiryDto,
    inquiryId: string,
  ): Promise<void> {
    this.cleanupNotificationSentKeys();
    const dedupeKey = `gb:${inquiryId}`;
    if (this.notificationSentKeys.has(dedupeKey)) {
      this.logger.log(
        'Skipping duplicate admin notification for same inquiry (already sent)',
        this.context,
        { inquiryId },
      );
      return;
    }

    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('groupBooking');
    if (!adminEmail) {
      this.logger.warn(
        'Group booking form admin email not configured; skipping admin notification',
        this.context,
        { inquiryId, email: dto.email },
      );
      this.logDirectEmail(dto, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();

    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Group Booking Inquiry from ${dto.firstName} ${dto.lastName}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject: subject,
            content: emailContent,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phoneNo: dto.phoneNo,
              eventType: dto.eventType,
              companyName: dto.companyName,
            },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        this.notificationSentKeys.set(dedupeKey, Date.now());
        this.logger.log(
          'Admin notification email sent successfully',
          this.context,
          { adminEmail, subject },
        );
      } catch (error: any) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [adminEmail],
              type: 'EMAIL',
              subject: `New Group Booking Inquiry from ${dto.firstName} ${dto.lastName}`,
              hasContent: !!this.buildEmailContent(dto),
            },
          },
        );
        this.logDirectEmail(dto, adminEmail);
      }
    } else {
      this.logDirectEmail(dto, adminEmail);
    }
  }

  /**
   * Send acknowledgement email to the client who submitted the group booking inquiry
   */
  private async sendClientNotification(
    dto: SubmitGroupBookingInquiryDto,
  ): Promise<void> {
    if (!dto.email) {
      this.logger.warn(
        'Skipping group booking client acknowledgement email - no email provided',
        this.context,
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification service URL not configured; skipping group booking client acknowledgement email',
        this.context,
      );
      return;
    }

    try {
      // For clients, use a simpler acknowledgement template without the full admin table
      const emailContent = this.buildClientEmailContent(dto);
      const subject = 'We have received your group booking inquiry';

      await axios.post(
        `${this.notificationServiceUrl}/api/notification/send`,
        {
          to: [dto.email],
          type: 'EMAIL',
          subject,
          content: emailContent,
          keywords: {
            firstName: dto.firstName,
            lastName: dto.lastName,
            email: dto.email,
            phoneNo: dto.phoneNo,
            eventType: dto.eventType,
            companyName: dto.companyName,
          },
          withGeneralTemplate: true,
          sendNotificationTo: NotificationSendTypeEnum.CLIENT,
        },
        {
          timeout: 10000,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      this.logger.log(
        'Group booking client acknowledgement email sent successfully',
        this.context,
        { clientEmail: dto.email, subject },
      );
    } catch (error: any) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorResponse = error?.response?.data || error?.response || null;
      const errorStatus = error?.response?.status || 'N/A';

      this.logger.error(
        'Failed to send group booking client acknowledgement via notification service',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          clientEmail: dto.email,
          notificationServiceUrl: this.notificationServiceUrl,
          error: errorMessage,
          statusCode: errorStatus,
          errorResponse: errorResponse,
        },
      );
    }
  }

  /** Remove dedupe keys older than NOTIFICATION_DEDUPE_MS to avoid unbounded growth. */
  private cleanupNotificationSentKeys(): void {
    const cutoff = Date.now() - NOTIFICATION_DEDUPE_MS;
    for (const [key, at] of this.notificationSentKeys.entries()) {
      if (at < cutoff) this.notificationSentKeys.delete(key);
    }
  }

  /**
   * Fallback: log email content for manual sending (if notification service is not available)
   */
  private logDirectEmail(
    dto: SubmitGroupBookingInquiryDto,
    adminEmail: string,
  ): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Group Booking Inquiry from ${dto.firstName} ${dto.lastName}`;
    this.logger.log('Email notification (direct fallback)', this.context, {
      to: adminEmail,
      subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification (same structure as contact.service buildEmailContent)
   */
  private buildEmailContent(dto: SubmitGroupBookingInquiryDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const interestedActivities =
      (dto.interestedActivities?.length ?? 0) > 0
        ? (dto.interestedActivities ?? []).join(', ')
        : '—';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Group Booking Inquiry</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      You have received a new group booking inquiry from your website.
    </p>
  </div>

  <!-- Content -->
  <div style="padding:30px;">

    <table style="width:100%; border-collapse:collapse; margin:0;">
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;">
          First Name:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>${dto.firstName}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Last Name:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>${dto.lastName}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Email:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <a href="mailto:${dto.email}" style="color:#007bff; text-decoration:none;">${dto.email}</a>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Phone:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <a href="tel:${dto.phoneNo}" style="color:#007bff; text-decoration:none;">${dto.phoneNo}</a>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Company:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.companyName ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Title:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.title ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Start Date:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.startDate ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          End Date:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.endDate ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Adult Guests:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.adultGuests ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Children Guests:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.childrenGuests ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Event Type:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.eventType ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Interested Activities:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${interestedActivities}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Request Type:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.requestType ?? '—'}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Event Description:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529; white-space:pre-wrap; word-wrap:break-word;">
          ${(dto.eventDescription ?? '—').replace(/\n/g, '<br>')}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Privacy Consent:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.privacyConsent ? 'Yes' : 'No'}
        </td>
      </tr>
    </table>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated notification from the group booking inquiry form.
      </p>
    </div>

  </div>

</div>
    `;
  }

  /**
   * Build simpler HTML email content for client group booking acknowledgement
   */
  private buildClientEmailContent(dto: SubmitGroupBookingInquiryDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const firstName =
      dto.firstName?.trim() || dto.email?.split('@')[0] || 'Guest';

    const eventLabel =
      dto.eventType?.trim() || dto.title?.trim() || 'your group event';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Group booking inquiry received</h2>
  </div>

  <div style="padding:30px;">
    <p style="font-size:16px; margin:0 0 16px 0;">Hi ${firstName},</p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      Thank you for reaching out about <strong>${eventLabel}</strong>. Our team has received your inquiry
      and will review the details to prepare options that best fit your group.
    </p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      One of our specialists will contact you shortly using the information you provided to discuss dates,
      group size, and activities.
    </p>

    <p style="font-size:16px; margin:24px 0 8px 0;">
      Best regards,<br />
      <strong>The AOAP Group Booking Team</strong>
    </p>

    <div style="margin-top:24px; padding-top:12px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:8px; font-style:italic;">
        <strong>Note:</strong> This email confirms that we received your group booking inquiry.
      </p>
    </div>
  </div>

</div>
    `;
  }

  /**
   * Sync group booking inquiry to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates group booking table is_sync = true. On failure: logs issue only, does not update is_sync.
   */
  private async syncGroupBookingToConnector(inquiry: {
    inquiryId: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNo: string;
    companyName?: string;
    startDate?: Date | null;
    endDate?: Date | null;
    adultGuests?: number | null;
    childrenGuests?: number | null;
    eventType?: string | null;
    interestedActivities?: string[] | null;
    eventDescription?: string | null;
    title?: string | null;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping group booking sync',
        this.context,
        { inquiryId: inquiry.inquiryId },
      );
      return;
    }

    const formatDate = (d: Date | null | undefined): string =>
      d ? new Date(d).toISOString().split('T')[0] : '';
    const interestedActivitiesStr =
      inquiry.interestedActivities &&
      Array.isArray(inquiry.interestedActivities)
        ? inquiry.interestedActivities.join(', ')
        : '';

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    const payload = {
      guestId: String(inquiry.inquiryId),
      email: inquiry.email,
      mobile: inquiry.phoneNo,
      isActive: true,
      source: 'Group Booking Form',
      tags: ['group_booking_inquiry'],
      profile: {
        firstName: inquiry.firstName,
        lastName: inquiry.lastName,
        companyName: inquiry.companyName,
      },
      customFields: {
        corporate_start_date: formatDate(inquiry.startDate),
        corporate_end_date: formatDate(inquiry.endDate),
        adult_guests:
          inquiry.adultGuests != null ? String(inquiry.adultGuests) : '',
        children_guests:
          inquiry.childrenGuests != null ? String(inquiry.childrenGuests) : '',
        event_type: inquiry.eventType ?? '',
        interested_activities: interestedActivitiesStr,
        event_description: inquiry.eventDescription ?? '',
        title: inquiry.title ?? '',
      },
    };

    try {
      const response = await axios.post(url, payload, {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' },
      });

      const statusOk = response?.status >= 200 && response?.status < 300;
      const bodySuccess = response?.data?.success === true;
      if (statusOk && bodySuccess) {
        await this.groupBookingInquiryRepo.updateIsSync(inquiry.inquiryId);
        this.logger.log(
          'Group booking inquiry synced to connector successfully; is_sync set to true',
          this.context,
          payload,
        );
      } else {
        this.logger.warn(
          'Connector group booking sync not successful; is_sync not updated',
          this.context,
          {
            inquiryId: inquiry.inquiryId,
            status: response?.status,
            success: response?.data?.success,
            message: response?.data?.message,
          },
        );
      }
    } catch (error: any) {
      const status = error?.response?.status;
      const statusText = error?.response?.statusText;
      const responseData = error?.response?.data;
      const message = error?.message || String(error);

      this.logger.error(
        'Connector group booking sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          inquiryId: inquiry.inquiryId,
          email: inquiry.email,
          url,
          status,
          statusText,
          responseData,
          errorMessage: message,
        },
      );
      throw error;
    }
  }
}
