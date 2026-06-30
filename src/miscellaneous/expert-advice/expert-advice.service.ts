import {
  SubmitExpertAdviceDto,
  SubmitExpertAdviceResponseDto,
  FilterExpertAdviceDto,
  WinstonLogger,
  ExpertAdviceRepo,
  PrepareExportOptions,
  ExportRequestDto,
  ExportRepo,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { expertAdviceConfig, parseNotificationBcc } from '@/config/config';

@Injectable()
export class ExpertAdviceService {
  private readonly context = ExpertAdviceService.name;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;
  private readonly notificationBcc: string[];

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly expertAdviceRepo: ExpertAdviceRepo,
    private readonly exportService: ExportRepo,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      expertAdviceConfig.notificationServiceUrl;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      expertAdviceConfig.connectorServiceUrl ||
      '';
    this.notificationBcc =
      parseNotificationBcc(
        this.configService.get<string>('NOTIFICATION_BCC'),
      ) ?? [];
  }

  async submitExpertAdvice(
    dto: SubmitExpertAdviceDto,
  ): Promise<SubmitExpertAdviceResponseDto> {
    this.logger.log('Processing expert advice request...', this.context, {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      groupSize: dto.groupSize,
      tripType: dto.tripType,
      sxsExperience: dto.sxsExperience,
      priority: dto.priority,
    });

    try {
      // Save to database
      const request = await this.expertAdviceRepo.submitExpertAdvice(dto);

      const response: SubmitExpertAdviceResponseDto = {
        success: true,
        message:
          'Your expert advice request has been submitted successfully. We will call you shortly.',
        submittedAt: request.createdAt.toISOString(),
      };

      this.logger.log(
        'Expert advice request processed successfully',
        this.context,
        {
          submittedAt: response.submittedAt,
          requestId: request.requestId,
          name: request.name,
          groupSize: request.groupSize,
        },
      );

      // Send email notification to admin in background (fire and forget)
      this.sendAdminNotification(dto).catch((error) => {
        // Log error but don't fail the request
        this.logger.error(
          'Failed to send admin notification email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { expertAdvice: dto },
        );
      });

      // Send acknowledgement email to client in background (fire and forget)
      this.sendClientNotification(dto).catch((error) => {
        this.logger.error(
          'Failed to send expert advice acknowledgement email to client',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { expertAdvice: dto },
        );
      });

      // Sync expert advice to connector (GoHighLevel) in background; on success set is_sync=true, on failure log only
      this.syncExpertAdviceToConnector(request).catch((error) => {
        this.logger.error(
          'Expert advice connector sync failed (is_sync not updated)',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { requestId: request.requestId, email: request.email },
        );
      });

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process expert advice request',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { expertAdvice: dto },
      );
      throw error;
    }
  }

  /**
   * Sync expert advice request to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates expert_advice_requests is_sync = true. On failure: logs only, does not update is_sync.
   * Sends contact to GHL with source "Expert Advice Request Form", tag "expert_advice_request", and form fields as customFields.
   */
  private async syncExpertAdviceToConnector(submission: {
    requestId: string;
    name: string;
    email: string;
    phone: string | null;
    groupSize: number;
    tripType: string;
    sxsExperience: string;
    priority: string;
    smsConsent: boolean;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping expert advice sync',
        this.context,
        { requestId: submission.requestId },
      );
      return;
    }

    const nameParts = submission.name.trim().split(/\s+/);
    const firstName = nameParts[0] || submission.name;
    const lastName = nameParts.slice(1).join(' ') || '';

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    const payload = {
      guestId: String(submission.requestId),
      email: submission.email,
      mobile: submission.phone || undefined,
      isActive: true,
      source: 'Expert Advice Request Form',
      tags: ['expert_advice_request'],
      profile: {
        firstName,
        lastName,
      },
      // Same level as name, email, mobile (not in customFields)
      group_size: String(submission.groupSize),
      trip_type: submission.tripType,
      sxs_interest_level: submission.sxsExperience,
      trip_priority: submission.priority,
      sms_consent: submission.smsConsent ? 'true' : 'false',
    };

    try {
      const response = await axios.post(url, payload, {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' },
      });

      const statusOk = response?.status >= 200 && response?.status < 300;
      const bodySuccess = response?.data?.success === true;
      if (statusOk && bodySuccess) {
        await this.expertAdviceRepo.updateIsSync(submission.requestId);
        this.logger.log(
          'Expert advice synced to connector successfully; is_sync set to true',
          this.context,
          { requestId: submission.requestId },
        );
      } else {
        this.logger.warn(
          'Connector sync not successful; is_sync not updated',
          this.context,
          {
            requestId: submission.requestId,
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
        'Expert advice connector sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          requestId: submission.requestId,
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
  private async sendAdminNotification(
    dto: SubmitExpertAdviceDto,
  ): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('expertAdvice');
    if (!adminEmail) {
      this.logger.warn(
        'Expert advice form admin email not configured; skipping admin notification',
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
        const subject = `New Expert Advice Request from ${dto.name}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject: subject,
            content: emailContent,
            keywords: {
              name: dto.name,
              email: dto.email,
              phone: dto.phone || 'Not provided',
              groupSize: dto.groupSize,
              tripType: dto.tripType,
              sxsExperience: dto.sxsExperience,
              priority: dto.priority,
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
              subject: `New Expert Advice Request from ${dto.name}`,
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
   * Send acknowledgement email to the client who requested expert advice
   */
  private async sendClientNotification(
    dto: SubmitExpertAdviceDto,
  ): Promise<void> {
    if (!dto.email) {
      this.logger.warn(
        'Skipping expert advice client acknowledgement email - no email provided',
        this.context,
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification service URL not configured; skipping expert advice client acknowledgement email',
        this.context,
      );
      return;
    }

    try {
      // For clients, use a simpler acknowledgement template without the full admin table
      const emailContent = this.buildClientEmailContent(dto);
      const subject = 'We have received your expert advice request';

      await axios.post(
        `${this.notificationServiceUrl}/api/notification/send`,
        {
          to: [dto.email],
          type: 'EMAIL',
          subject,
          content: emailContent,
          keywords: {
            name: dto.name,
            email: dto.email,
            phone: dto.phone || 'Not provided',
            groupSize: dto.groupSize,
            tripType: dto.tripType,
            sxsExperience: dto.sxsExperience,
            priority: dto.priority,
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
        'Expert advice client acknowledgement email sent successfully',
        this.context,
        { clientEmail: dto.email, subject },
      );
    } catch (error: any) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorResponse = error?.response?.data || error?.response || null;
      const errorStatus = error?.response?.status || 'N/A';

      this.logger.error(
        'Failed to send expert advice client acknowledgement via notification service',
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
  private logDirectEmail(dto: SubmitExpertAdviceDto, adminEmail: string): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Expert Advice Request from ${dto.name}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification (same structure as contact.service buildEmailContent)
   */
  private buildEmailContent(dto: SubmitExpertAdviceDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const contactInfo: string[] = [];
    if (dto.email) {
      contactInfo.push(
        `<a href="mailto:${dto.email}" style="color:#007bff; text-decoration:none;">${dto.email}</a>`,
      );
    }
    if (dto.phone) {
      contactInfo.push(dto.phone);
    }
    const contactDisplay =
      contactInfo.length > 0
        ? contactInfo.join(' | ')
        : 'No contact information provided';
    const contactLabel =
      dto.email && dto.phone ? 'Email & Phone' : dto.email ? 'Email' : 'Phone';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Expert Advice Request</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      Not sure where to start? We have Expert Advice to Get you started.
    </p>
  </div>

  <!-- Content -->
  <div style="padding:30px;">

    <table style="width:100%; border-collapse:collapse; margin:0;">
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;">
          Name:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>${dto.name}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Contact (${contactLabel}):
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${contactDisplay}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Group Size:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          We are a group of <strong>${dto.groupSize}</strong> people
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Trip Type:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          This trip is more of a <strong>${dto.tripType}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Side-by-Side (SxS) Experience:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          When it comes to Side-by-Sides (SxS), we're <strong>${dto.sxsExperience}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Priority:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#fff3cd; border-left:4px solid #ffc107; color:#212529;">
          What matters most to us is <strong>${dto.priority}</strong>
        </td>
      </tr>
    </table>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated notification. Please contact the customer using the provided contact information to provide expert advice.
      </p>
    </div>

  </div>

</div>
    `;
  }

  /**
   * Build simpler HTML email content for client expert advice acknowledgement
   */
  private buildClientEmailContent(dto: SubmitExpertAdviceDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const name = dto.name?.trim() || dto.email?.split('@')[0] || 'Guest';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">We’ve received your expert advice request</h2>
  </div>

  <div style="padding:30px;">
    <p style="font-size:16px; margin:0 0 16px 0;">Hi ${name},</p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      Thank you for reaching out for expert advice. Our team will review your answers and one of our specialists
      will contact you shortly to help plan the right Side-by-Side (SxS) experience for your group.
    </p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      If you need to share additional details before we call, you can simply reply to this email.
    </p>

    <p style="font-size:16px; margin:24px 0 8px 0;">
      Best regards,<br />
      <strong>The AOAP Expert Advice Team</strong>
    </p>

    <div style="margin-top:24px; padding-top:12px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:8px; font-style:italic;">
        <strong>Note:</strong> This email confirms that we received your expert advice request.
      </p>
    </div>
  </div>

</div>
    `;
  }

  /**
   * Get expert advice requests with filters and pagination
   */
  async getRequestsWithFilters(filterDto: FilterExpertAdviceDto): Promise<{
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
      const result = await this.expertAdviceRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((req) => ({
          requestId: req.requestId,
          name: req.name,
          email: req.email,
          phone: req.phone,
          groupSize: req.groupSize,
          tripType: req.tripType,
          sxsExperience: req.sxsExperience,
          priority: req.priority,
          status: req.status,
          smsConsent: req.smsConsent,
          privacyConsent: req.privacyConsent,
          isActive: req.isActive,
          isSync: req.isSync,
          responseNotes: req.responseNotes,
          createdAt: req.createdAt.toISOString(),
          updatedAt: req.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read expert advice requests with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }

  public getExpertAdviceExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: [],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'expert_advice_export',
      title: 'Expert Advice Export Report',
    };
  }

  async export(query: FilterExpertAdviceDto, body: ExportRequestDto) {
    const opts = this.getExpertAdviceExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.expertAdviceRepo.findWithFilters(query),
    });

    return payload;
  }
}
