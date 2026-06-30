import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { concernConfig } from '@/config/config';
import {
  ContactFormRepo,
  SubmitContactDto,
  SubmitContactResponseDto,
  FilterContactDto,
  WinstonLogger,
  PrepareExportOptions,
  FilterConcernDto,
  ExportRequestDto,
  ExportRepo,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class ContactService {
  private readonly context = ContactService.name;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly contactFormRepo: ContactFormRepo,
    private readonly exportService: ExportRepo,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      concernConfig.connectorServiceUrl;
  }

  async submitContact(
    dto: SubmitContactDto,
  ): Promise<SubmitContactResponseDto> {
    this.logger.log('Processing contact form submission...', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phoneNo: dto.phoneNo,
    });

    try {
      // Save to database
      const submission = await this.contactFormRepo.submitContactForm(dto);

      const response: SubmitContactResponseDto = {
        success: true,
        message: 'Thank you for contacting us! We will get back to you soon.',
        submittedAt: submission.createdAt.toISOString(),
      };

      this.logger.log(
        'Contact form submission processed successfully',
        this.context,
        {
          submittedAt: response.submittedAt,
          contactId: submission.contactId,
          email: submission.email,
        },
      );

      // Send email notification to admin in background (fire and forget)
      this.sendAdminNotification(dto).catch((error) => {
        // Log error but don't fail the request
        this.logger.error(
          'Failed to send admin notification email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { contact: dto },
        );
      });

      // Send acknowledgement email to client in background (fire and forget)
      this.sendClientNotification(dto).catch((error) => {
        this.logger.error(
          'Failed to send client contact acknowledgement email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { contact: dto },
        );
      });

      // Sync contact to connector (GoHighLevel) in background; on success set is_sync=true, on failure log only
      this.syncContactToConnector(submission).catch((error) => {
        this.logger.error(
          'Contact connector sync failed (is_sync not updated)',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { contactId: submission.contactId, email: submission.email },
        );
      });

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process contact form submission',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { contact: dto },
      );
      throw error;
    }
  }

  /**
   * Get all contact form submissions (admin only)
   */
  async getAllSubmissions(): Promise<any[]> {
    try {
      const submissions = await this.contactFormRepo.findAll();
      return submissions.map((sub) => ({
        id: sub.contactId,
        timestamp: sub.createdAt.toISOString(),
        firstName: sub.firstName,
        lastName: sub.lastName,
        phoneNo: sub.phoneNo,
        email: sub.email,
        message: sub.message,
        referralSource: sub.referralSource ?? null,
        visitReason: sub.visitReason ?? null,
        smsConsent: sub.smsConsent,
        privacyConsent: sub.privacyConsent,
        status: sub.status,
      }));
    } catch (error) {
      this.logger.error(
        'Failed to read contact submissions from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      return [];
    }
  }

  /**
   * Get contact form submissions with filters and pagination
   */
  async getSubmissionsWithFilters(filterDto: FilterContactDto): Promise<{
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
      const result = await this.contactFormRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((sub) => ({
          contactId: sub.contactId,
          firstName: sub.firstName,
          lastName: sub.lastName,
          phoneNo: sub.phoneNo,
          email: sub.email,
          message: sub.message,
          referralSource: sub.referralSource ?? null,
          visitReason: sub.visitReason ?? null,
          smsConsent: sub.smsConsent,
          privacyConsent: sub.privacyConsent,
          status: sub.status,
          isActive: sub.isActive,
          isSync: sub.isSync,
          createdAt: sub.createdAt.toISOString(),
          updatedAt: sub.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read contact submissions with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }

  /**
   * Sync contact form submission to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates contact table is_sync = true. On failure: logs issue only, does not update is_sync.
   */
  private async syncContactToConnector(submission: {
    contactId: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNo: string;
    message: string;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping contact sync',
        this.context,
        { contactId: submission.contactId },
      );
      return;
    }

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    // Payload per connector TESTING.md: guestId = contact us table insert id (contact_id)
    const payload = {
      guestId: String(submission.contactId),
      email: submission.email,
      mobile: submission.phoneNo,
      isActive: true,
      source: 'Contact Section Form',
      tags: ['general_contact_form'],
      profile: {
        firstName: submission.firstName,
        lastName: submission.lastName,
      },
      customFields: {
        your_message: submission.message ?? '',
      },
    };

    try {
      const response = await axios.post(url, payload, {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' },
      });

      // Connector returns 200 even when GHL sync fails; body has success: true/false. Only set is_sync true when both 2xx and success === true.
      const statusOk = response?.status >= 200 && response?.status < 300;
      const bodySuccess = response?.data?.success === true;
      if (statusOk && bodySuccess) {
        await this.contactFormRepo.updateIsSync(submission.contactId);
        this.logger.log(
          'Contact synced to connector successfully; is_sync set to true',
          this.context,
          payload,
        );
      } else {
        // 2xx but success false (e.g. GHL 422 invalid email), or non-2xx: do not update is_sync
        this.logger.warn(
          'Connector sync not successful; is_sync not updated',
          this.context,
          {
            contactId: submission.contactId,
            status: response?.status,
            success: response?.data?.success,
            message: response?.data?.message,
          },
        );
      }
    } catch (error: any) {
      // On network/request failure: do not update is_sync, only log
      const status = error?.response?.status;
      const statusText = error?.response?.statusText;
      const responseData = error?.response?.data;
      const message = error?.message || String(error);

      this.logger.error(
        'Connector sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          contactId: submission.contactId,
          email: submission.email,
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

  /**
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(dto: SubmitContactDto): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('contact');
    if (!adminEmail) {
      this.logger.warn(
        'Contact form admin email not configured; skipping admin notification',
        this.context,
        { email: dto.email },
      );
      this.logDirectEmail(dto, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();

    // Use notification service URL from config file
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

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
              phoneNo: dto.phoneNo,
              email: dto.email,
              ...(dto.referralSource?.trim() && {
                referralSource: dto.referralSource.trim(),
              }),
              ...(dto.visitReason?.trim() && {
                visitReason: dto.visitReason.trim(),
              }),
            },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          {
            timeout: 10000, // 10 second timeout
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        this.logger.log(
          'Admin notification email sent successfully',
          this.context,
          { adminEmail, subject },
        );
      } catch (error: any) {
        // Extract detailed error information
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        // If notification service fails, log the error with details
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
              subject: `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`,
              hasContent: !!this.buildEmailContent(dto),
            },
          },
        );
        // Fallback: log email content for manual sending
        this.logDirectEmail(dto, adminEmail);
      }
    } else {
      // Fallback: log email content for manual sending
      this.logDirectEmail(dto, adminEmail);
    }
  }

  /**
   * Send acknowledgement email to the client who submitted the contact form
   */
  private async sendClientNotification(dto: SubmitContactDto): Promise<void> {
    if (!dto.email) {
      this.logger.warn(
        'Skipping client contact acknowledgement email - no client email provided',
        this.context,
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification service URL not configured; skipping client contact acknowledgement email',
        this.context,
      );
      return;
    }

    try {
      const emailContent = this.buildClientAcknowledgementEmail(dto);
      const subject = 'We have received your contact form submission';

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
            phoneNo: dto.phoneNo,
            email: dto.email,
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
        'Client contact acknowledgement email sent successfully',
        this.context,
        { clientEmail: dto.email, subject },
      );
    } catch (error: any) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorResponse = error?.response?.data || error?.response || null;
      const errorStatus = error?.response?.status || 'N/A';

      this.logger.error(
        'Failed to send client contact acknowledgement via notification service',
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

  /**
   * Fallback method to log email content (if notification service is not available)
   */
  private logDirectEmail(dto: SubmitContactDto, adminEmail: string): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Build HTML email content for admin notification
   */
  private buildEmailContent(dto: SubmitContactDto): string {
    const referral = dto.referralSource?.trim();
    const visit = dto.visitReason?.trim();
    const optionalFieldRows = [
      referral
        ? `
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Referral source:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${this.escapeHtml(referral)}
        </td>
      </tr>`
        : '',
      visit
        ? `
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Visit reason:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${this.escapeHtml(visit)}
        </td>
      </tr>`
        : '',
    ].join('');

    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Contact Form Submission</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      You have received a new contact form submission from your website.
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
          <a href="mailto:${dto.email}" style="color:#007bff; text-decoration:none;">
            ${dto.email}
          </a>
        </td>
      </tr>

      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Phone Number:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <a href="tel:${dto.phoneNo}" style="color:#007bff; text-decoration:none;">
            ${dto.phoneNo}
          </a>
        </td>
      </tr>
      ${optionalFieldRows}
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Message:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529; white-space:pre-wrap; word-wrap:break-word;">
          ${dto.message.replace(/\n/g, '<br>')}
        </td>
      </tr>

      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          SMS Consent:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.smsConsent ? 'Yes' : 'No'}
        </td>
      </tr>

      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Privacy Policy Consent:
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
        <strong>Note:</strong> This is an automated notification from the contact form.
      </p>
    </div>

  </div>

</div>
    `;
  }

  /**
   * Build HTML email content for client acknowledgement.
   * This is intentionally simple and does not include the full form data table.
   */
  private buildClientAcknowledgementEmail(dto: SubmitContactDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const firstName = dto.firstName || 'Guest';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Thank you for contacting us</h2>
  </div>

  <!-- Content -->
  <div style="padding:30px; font-size:15px;">
    <p style="margin:0 0 15px 0;">Dear ${firstName},</p>

    <p style="margin:0 0 10px 0;">
      Thank you for reaching out to us via our website contact form.
    </p>

    <p style="margin:0 0 10px 0;">
      We have received your enquiry and a member of our team will review it and get back to you shortly using the contact details you provided.
    </p>

    <p style="margin:0 0 20px 0;">
      If your enquiry is urgent, please feel free to contact us directly through our official phone number or email address listed on our website.
    </p>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated acknowledgement confirming we have received your contact request.
      </p>
    </div>

  </div>

</div>
    `;
  }

  public getContactUsExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'contact_us_export',
      title: 'Contact Us Export Report',
    };
  }

  async export(query: FilterConcernDto, body: ExportRequestDto) {
    const opts = this.getContactUsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.contactFormRepo.findWithFilters(query),
    });

    return payload;
  }
}
