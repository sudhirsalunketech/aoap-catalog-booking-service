import { concernConfig } from '@/config/config';
import {
  GroupBookingInquiryRepo,
  SubmitGroupBookingInquiryDto,
  SubmitGroupBookingInquiryResponseDto,
  FilterGroupBookingInquiryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class GroupBookingService {
  private readonly context = GroupBookingService.name;
  private readonly adminEmail: string;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly groupBookingInquiryRepo: GroupBookingInquiryRepo,
  ) {
    this.adminEmail =
      this.configService.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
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
    this.logger.log('Processing group booking inquiry submission...', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phoneNo: dto.phoneNo,
      eventType: dto.eventType,
    });

    try {
      // Save to database
      const inquiry = await this.groupBookingInquiryRepo.submitGroupBookingInquiry(dto);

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

      // Send email notification to admin in background (fire and forget)
      this.sendAdminNotification(dto).catch((error) => {
        this.logger.error(
          'Failed to send admin notification email',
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
      const result = await this.groupBookingInquiryRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((inquiry) => ({
          inquiryId: inquiry.inquiryId,
          firstName: inquiry.firstName,
          lastName: inquiry.lastName,
          phoneNo: inquiry.phoneNo,
          email: inquiry.email,
          companyName: inquiry.companyName,
          title: inquiry.title,
          startDate: inquiry.startDate ? inquiry.startDate.toISOString().split('T')[0] : null,
          endDate: inquiry.endDate ? inquiry.endDate.toISOString().split('T')[0] : null,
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
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(
    dto: SubmitGroupBookingInquiryDto,
  ): Promise<void> {
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Group Booking Inquiry from ${dto.firstName} ${dto.lastName}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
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
          },
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        this.logger.log(
          'Admin notification email sent successfully',
          this.context,
          { adminEmail: this.adminEmail, subject },
        );
      } catch (error: any) {
        this.logger.error(
          'Failed to send notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail: this.adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: error?.message ?? String(error),
            statusCode: error?.response?.status ?? 'N/A',
          },
        );
        this.logDirectEmail(dto);
      }
    } else {
      this.logDirectEmail(dto);
    }
  }

  /**
   * Fallback: log email content for manual sending (if notification service is not available)
   */
  private logDirectEmail(dto: SubmitGroupBookingInquiryDto): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Group Booking Inquiry from ${dto.firstName} ${dto.lastName}`;
    this.logger.log('Email notification (direct fallback)', this.context, {
      to: this.adminEmail,
      subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification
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
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f4f4f4; }
            .container { max-width: 700px; margin: 20px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
            .header { background-color: #8B4513; color: #ffffff; padding: 30px 20px; text-align: center; }
            .header h2 { margin: 0; font-size: 24px; font-weight: 600; }
            .header p { margin: 10px 0 0 0; font-size: 14px; opacity: 0.9; }
            .content { padding: 30px; }
            table { width: 100%; border-collapse: collapse; margin: 0; }
            table td { padding: 15px; border: 1px solid #dee2e6; vertical-align: top; }
            .label-cell { background-color: #f8f9fa; font-weight: bold; color: #495057; width: 250px; }
            .value-cell { background-color: #ffffff; color: #212529; }
            .message-cell { background-color: #ffffff; color: #212529; white-space: pre-wrap; word-wrap: break-word; }
            .footer { margin-top: 20px; padding-top: 15px; border-top: 1px solid #dee2e6; color: #6c757d; font-size: 12px; text-align: center; }
            a { color: #007bff; text-decoration: none; }
            a:hover { text-decoration: underline; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Group Booking Inquiry</h2>
              <p>You have received a new group booking inquiry from your website.</p>
            </div>
            <div class="content">
              <table>
                <tr><td class="label-cell">First Name:</td><td class="value-cell"><strong>${dto.firstName}</strong></td></tr>
                <tr><td class="label-cell">Last Name:</td><td class="value-cell"><strong>${dto.lastName}</strong></td></tr>
                <tr><td class="label-cell">Email:</td><td class="value-cell"><a href="mailto:${dto.email}">${dto.email}</a></td></tr>
                <tr><td class="label-cell">Phone:</td><td class="value-cell"><a href="tel:${dto.phoneNo}">${dto.phoneNo}</a></td></tr>
                <tr><td class="label-cell">Company:</td><td class="value-cell">${dto.companyName ?? '—'}</td></tr>
                <tr><td class="label-cell">Title:</td><td class="value-cell">${dto.title ?? '—'}</td></tr>
                <tr><td class="label-cell">Start Date:</td><td class="value-cell">${dto.startDate ?? '—'}</td></tr>
                <tr><td class="label-cell">End Date:</td><td class="value-cell">${dto.endDate ?? '—'}</td></tr>
                <tr><td class="label-cell">Adult Guests:</td><td class="value-cell">${dto.adultGuests ?? '—'}</td></tr>
                <tr><td class="label-cell">Children Guests:</td><td class="value-cell">${dto.childrenGuests ?? '—'}</td></tr>
                <tr><td class="label-cell">Event Type:</td><td class="value-cell">${dto.eventType ?? '—'}</td></tr>
                <tr><td class="label-cell">Interested Activities:</td><td class="value-cell">${interestedActivities}</td></tr>
                <tr><td class="label-cell">Request Type:</td><td class="value-cell">${dto.requestType ?? '—'}</td></tr>
                <tr><td class="label-cell">Event Description:</td><td class="message-cell">${(dto.eventDescription ?? '—').replace(/\n/g, '<br>')}</td></tr>
                <tr><td class="label-cell">Privacy Consent:</td><td class="value-cell">${dto.privacyConsent ? 'Yes' : 'No'}</td></tr>
              </table>
              <div class="footer">
                <p>Submitted at: ${submissionDate}</p>
                <p style="margin-top: 10px; font-style: italic;"><strong>Note:</strong> This is an automated notification from the group booking inquiry form.</p>
              </div>
            </div>
          </div>
        </body>
      </html>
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
      inquiry.interestedActivities && Array.isArray(inquiry.interestedActivities)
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
        adult_guests: inquiry.adultGuests != null ? String(inquiry.adultGuests) : '',
        children_guests: inquiry.childrenGuests != null ? String(inquiry.childrenGuests) : '',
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
