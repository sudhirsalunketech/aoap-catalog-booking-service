import { concernConfig } from '@/config/config';
import {
  SubmitConcernDto,
  SubmitConcernResponseDto,
  FilterConcernDto,
  ConcernFormRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class ConcernService {
  private readonly context = ConcernService.name;
  private readonly adminEmail: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly concernFormRepo: ConcernFormRepo,
  ) {
    // Get admin email from config (env variable or default)
    this.adminEmail =
      this.configService.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_SERVICE_URL') ||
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
      const submission = await this.concernFormRepo.submitConcernForm(dto, fileUrls);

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
  async getConcernsWithFilters(
    filterDto: FilterConcernDto,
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

  /**
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): Promise<void> {
    const notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_SERVICE_URL') ||
      concernConfig.notificationServiceUrl;

    // If notification service URL is configured, use it
    if (notificationServiceUrl) {
      try {
        await axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
            type: 'EMAIL',
            subject: `New Concern Submitted: ${dto.typeOfConcern}`,
            content: this.buildEmailContent(dto, fileUrls),
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phoneNumber: dto.phoneNumber,
              typeOfConcern: dto.typeOfConcern,
              description: dto.description,
            },
          },
          {
            timeout: 5000, // 5 second timeout
          },
        );

        this.logger.log(
          'Admin notification email sent successfully',
          this.context,
          { adminEmail: this.adminEmail },
        );
      } catch (error) {
        // If notification service fails, try direct email approach
        this.logger.warn(
          'Notification service unavailable, using fallback',
          this.context,
        );
        await this.sendDirectEmail(dto, fileUrls);
      }
    } else {
      // Fallback: send direct email if notification service is not configured
      await this.sendDirectEmail(dto, fileUrls);
    }
  }

  /**
   * Fallback method to send email directly (if notification service is not available)
   */
  private async sendDirectEmail(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): Promise<void> {
    // For now, just log the email content
    // In production, you would integrate with your email service (SendGrid, SES, etc.)
    const emailContent = this.buildEmailContent(dto, fileUrls);

    this.logger.log('Email notification (direct)', this.context, {
      to: this.adminEmail,
      subject: `New Concern Submitted: ${dto.typeOfConcern}`,
      content: emailContent,
    });

    // TODO: Integrate with actual email service (SendGrid, AWS SES, etc.)
    // Example:
    // await this.emailService.send({
    //   to: this.adminEmail,
    //   subject: `New Concern Submitted: ${dto.typeOfConcern}`,
    //   html: emailContent,
    // });
  }

  /**
   * Build HTML email content for admin notification
   */
  private buildEmailContent(
    dto: SubmitConcernDto,
    fileUrls?: string[],
  ): string {
    const concernTypeLabels: Record<string, string> = {
      SERVICE_QUALITY: 'Service Quality',
      CLEANLINESS: 'Cleanliness',
      STAFF_BEHAVIOR: 'Staff Behavior',
      FACILITY_ISSUE: 'Facility Issue',
      BILLING: 'Billing',
      SAFETY: 'Safety',
      NOISE: 'Noise',
      OTHER: 'Other',
    };

    const concernTypeLabel =
      concernTypeLabels[dto.typeOfConcern] || dto.typeOfConcern;

    let filesSection = '';
    if (fileUrls && fileUrls.length > 0) {
      filesSection = `
        <tr>
          <td style="padding: 12px; background-color: #f8f9fa; font-weight: bold; border: 1px solid #dee2e6; width: 200px;">Supporting Files:</td>
          <td style="padding: 12px; border: 1px solid #dee2e6;">
            <ul style="margin: 0; padding-left: 20px;">
              ${fileUrls.map((url) => `<li style="margin-bottom: 5px;"><a href="${url}" style="color: #007bff; text-decoration: none;">${url}</a></li>`).join('')}
            </ul>
          </td>
        </tr>
      `;
    }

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
          <style>
            body { 
              font-family: Arial, sans-serif; 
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
              background-color: #343a40; 
              color: #ffffff;
              padding: 20px; 
              text-align: center;
            }
            .header h2 {
              margin: 0;
              font-size: 24px;
              font-weight: 600;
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
              padding: 12px;
              border: 1px solid #dee2e6;
              vertical-align: top;
            }
            .label-cell {
              background-color: #f8f9fa;
              font-weight: bold;
              color: #495057;
              width: 200px;
            }
            .value-cell {
              background-color: #ffffff;
              color: #212529;
            }
            .description-cell {
              background-color: #f9f9f9;
              border-left: 4px solid #007bff;
              padding: 15px;
              white-space: pre-wrap;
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
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">Type of Concern:</td>
                  <td class="value-cell">${concernTypeLabel}</td>
                </tr>
                <tr>
                  <td class="label-cell">Submitted By:</td>
                  <td class="value-cell">${dto.firstName} ${dto.lastName}</td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell">
                    <a href="mailto:${dto.email}">${dto.email}</a>
                  </td>
                </tr>
                <tr>
                  <td class="label-cell">Phone Number:</td>
                  <td class="value-cell">${dto.phoneNumber}</td>
                </tr>
                <tr>
                  <td class="label-cell">Description:</td>
                  <td class="description-cell">${dto.description.replace(/\n/g, '<br>')}</td>
                </tr>
                ${filesSection}
              </table>
              <div class="footer">
                Submitted at: ${submissionDate}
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
