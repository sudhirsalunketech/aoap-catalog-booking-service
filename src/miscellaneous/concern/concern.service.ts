import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { concernConfig } from '@/config/config';
import {
  SubmitConcernDto,
  SubmitConcernResponseDto,
  FilterConcernDto,
  ConcernFormRepo,
  WinstonLogger,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class ConcernService {
  private readonly context = ConcernService.name;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly concernFormRepo: ConcernFormRepo,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      concernConfig.connectorServiceUrl;
  }

  async submitConcern(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): Promise<SubmitConcernResponseDto> {
    this.logger.log('Attempting to submit concern...', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      typeOfConcern: dto.typeOfConcern,
      hasFiles: !!fileUrls?.length,
    });

    try {
      // Save to database
      const submission = await this.concernFormRepo.submitConcernForm(
        dto,
        fileUrls,
      );

      const response: SubmitConcernResponseDto = {
        success: true,
        message:
          'Your concern has been submitted successfully. Our management team will review it shortly.',
        submittedAt: submission.createdAt.toISOString(),
      };

      this.logger.log('Concern submitted successfully', this.context, {
        concernId: submission.concernId,
        submittedAt: response.submittedAt,
      });

      // Send email notification to admin in background (fire and forget)
      this.sendAdminNotification(dto, fileUrls).catch((error) => {
        // Log error but don't fail the request
        this.logger.error(
          'Failed to send admin notification email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { concern: dto },
        );
      });

      // Sync concern to connector (GoHighLevel) in background; on success set is_sync=true, on failure log only
      this.syncConcernToConnector(submission).catch((error) => {
        this.logger.error(
          'Concern connector sync failed (is_sync not updated)',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { concernId: submission.concernId, email: submission.email },
        );
      });

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process concern submission',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { concern: dto },
      );
      throw error;
    }
  }

  /**
   * Get concern form submissions with filters and pagination
   */
  async getConcernsWithFilters(filterDto: FilterConcernDto): Promise<{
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
      const result = await this.concernFormRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((concern) => ({
          concernId: concern.concernId,
          firstName: concern.firstName,
          lastName: concern.lastName,
          phoneNumber: concern.phoneNumber,
          email: concern.email,
          typeOfConcern: concern.typeOfConcern,
          description: concern.description,
          fileUrls: concern.fileUrls,
          privacyConsent: concern.privacyConsent,
          status: concern.status,
          isActive: concern.isActive,
          createdAt: concern.createdAt.toISOString(),
          updatedAt: concern.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read concern submissions with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }

  /** Human-readable label for concern type (used in subject and email body). */
  private getConcernTypeLabel(typeOfConcern: string): string {
    const labels: Record<string, string> = {
      SERVICE_QUALITY: 'Service Quality',
      CLEANLINESS: 'Cleanliness',
      STAFF_BEHAVIOR: 'Staff Behavior',
      FACILITY_ISSUE: 'Facility Issue',
      BILLING: 'Billing',
      SAFETY: 'Safety',
      NOISE: 'Noise',
      OTHER: 'Other',
    };
    return labels[typeOfConcern] || typeOfConcern;
  }

  /**
   * Build attachment list from supporting file URLs for the notification payload.
   */
  private buildConcernAttachments(
    fileUrls?: string[],
  ): { filename: string; url: string; contentType?: string }[] | undefined {
    if (!fileUrls?.length) return undefined;
    const extToMime: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      pdf: 'application/pdf',
    };
    return fileUrls.map((url, i) => {
      const segment = url.split('/').pop() || '';
      const ext = segment.split('.').pop()?.toLowerCase() || '';
      const filename =
        segment && /^[^/]+\.\w+$/.test(segment)
          ? segment
          : `SupportingFile_${i + 1}.${ext || 'bin'}`;
      return {
        filename,
        url,
        contentType: extToMime[ext] || undefined,
      };
    });
  }

  /**
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('concern');
    if (!adminEmail) {
      this.logger.warn(
        'Concern form admin email not configured; skipping admin notification',
        this.context,
        { email: dto.email },
      );
      await this.sendDirectEmail(dto, fileUrls, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();
    const notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;

    const concernTypeLabel = this.getConcernTypeLabel(dto.typeOfConcern);
    const subject = `New Concern Submitted: ${concernTypeLabel}`;

    // If notification service URL is configured, use it
    if (notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto, fileUrls);
        const attachments = this.buildConcernAttachments(fileUrls);

        await axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject,
            content: emailContent,
            attachments,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phoneNumber: dto.phoneNumber,
              typeOfConcern: dto.typeOfConcern,
              description: dto.description,
            },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          },
        );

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
            notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [adminEmail],
              type: 'EMAIL',
              subject,
              hasContent: !!this.buildEmailContent(dto, fileUrls),
            },
          },
        );
        await this.sendDirectEmail(dto, fileUrls, adminEmail);
      }
    } else {
      // Fallback: send direct email if notification service is not configured
      await this.sendDirectEmail(dto, fileUrls, adminEmail);
    }
  }

  /**
   * Fallback method to send email directly (if notification service is not available)
   */
  private async sendDirectEmail(
    dto: SubmitConcernDto,
    fileUrls: string[] | undefined,
    adminEmail: string,
  ): Promise<void> {
    // For now, just log the email content
    // In production, you would integrate with your email service (SendGrid, SES, etc.)
    const emailContent = this.buildEmailContent(dto, fileUrls);
    const subject = `New Concern Submitted: ${this.getConcernTypeLabel(dto.typeOfConcern)}`;

    this.logger.log('Email notification (direct)', this.context, {
      to: adminEmail,
      subject,
      content: emailContent,
    });

    // TODO: Integrate with actual email service (SendGrid, AWS SES, etc.)
    // Example:
    // await this.emailService.send({
    //   to: adminEmail,
    //   subject: `New Concern Submitted: ${dto.typeOfConcern}`,
    //   html: emailContent,
    // });
  }

  /**
   * Build HTML email content for admin notification (reference: expert-advice.service buildEmailContent)
   */
  private buildEmailContent(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): string {
    const concernTypeLabel = this.getConcernTypeLabel(dto.typeOfConcern);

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
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              line-height: 1.6; 
              color: #333; 
              margin: 0; 
              padding: 0; 
              background-color: #f4f4f4;
            }
            .container { 
              max-width: 700px; 
              margin: 20px auto; 
              background-color: #ffffff;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header { 
              background-color: #F5A623; 
              color: #ffffff;
              padding: 30px 20px; 
              text-align: center;
            }
            .header h2 {
              margin: 0;
              font-size: 24px;
              font-weight: 600;
            }
            .header p {
              margin: 10px 0 0 0;
              font-size: 14px;
              opacity: 0.9;
            }
            .content { 
              padding: 30px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0;
            }
            table td {
              padding: 15px;
              border: 1px solid #dee2e6;
              vertical-align: top;
            }
            .label-cell {
              background-color: #f8f9fa;
              font-weight: bold;
              color: #495057;
              width: 250px;
            }
            .value-cell {
              background-color: #ffffff;
              color: #212529;
            }
            .footer {
              margin-top: 20px;
              padding-top: 15px;
              border-top: 1px solid #dee2e6;
              color: #6c757d;
              font-size: 12px;
              text-align: center;
            }
            a {
              color: #007bff;
              text-decoration: none;
            }
            a:hover {
              text-decoration: underline;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Concern Submitted</h2>
              <p>You have received a new concern submission from your website.</p>
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">Type of Concern:</td>
                  <td class="value-cell"><strong>${concernTypeLabel}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Submitted By:</td>
                  <td class="value-cell">${dto.firstName} ${dto.lastName}</td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${dto.email}">${dto.email}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Phone Number:</td>
                  <td class="value-cell">${dto.phoneNumber}</td>
                </tr>
                <tr>
                  <td class="label-cell">Description:</td>
                  <td class="value-cell" style="white-space:pre-wrap; word-wrap:break-word;">${dto.description.replace(/\n/g, '<br>')}</td>
                </tr>
              </table>
              <div class="footer">
                <p>Submitted at: ${submissionDate}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification. Please review the concern using the provided details.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  /**
   * Sync concern submission to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates concern table is_sync = true. On failure: logs issue only, does not update is_sync.
   */
  private async syncConcernToConnector(submission: {
    concernId: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping concern sync',
        this.context,
        { concernId: submission.concernId },
      );
      return;
    }

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    const payload = {
      guestId: String(submission.concernId),
      email: submission.email,
      mobile: submission.phoneNumber,
      isActive: true,
      source: 'Concern Form',
      tags: ['concern-submission'],
      profile: {
        firstName: submission.firstName,
        lastName: submission.lastName,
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
        await this.concernFormRepo.updateIsSync(submission.concernId);
        this.logger.log(
          'Concern synced to connector successfully; is_sync set to true',
          this.context,
          payload,
        );
      } else {
        this.logger.warn(
          'Connector concern sync not successful; is_sync not updated',
          this.context,
          {
            concernId: submission.concernId,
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
        'Connector concern sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          concernId: submission.concernId,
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
}
