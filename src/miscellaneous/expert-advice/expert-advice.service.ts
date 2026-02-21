import {
  SubmitExpertAdviceDto,
  SubmitExpertAdviceResponseDto,
  FilterExpertAdviceDto,
  WinstonLogger,
  ExpertAdviceRepo,
  PrepareExportOptions,
  ExportRequestDto,
  ExportRepo,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { expertAdviceConfig } from '@/config/config';

@Injectable()
export class ExpertAdviceService {
  private readonly context = ExpertAdviceService.name;
  private readonly adminEmail: string;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly expertAdviceRepo: ExpertAdviceRepo,
    private readonly exportService: ExportRepo,
  ) {
    // Get admin email and URLs from config
    this.adminEmail = expertAdviceConfig.adminEmail;
    this.notificationServiceUrl = expertAdviceConfig.notificationServiceUrl;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      expertAdviceConfig.connectorServiceUrl ||
      '';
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
    // Use notification service URL from config file
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Expert Advice Request from ${dto.name}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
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
          { adminEmail: this.adminEmail, subject },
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
            adminEmail: this.adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [this.adminEmail],
              type: 'EMAIL',
              subject: `New Expert Advice Request from ${dto.name}`,
              hasContent: !!this.buildEmailContent(dto),
            },
          },
        );
        // Fallback: log email content for manual sending
        this.logDirectEmail(dto);
      }
    } else {
      // Fallback: log email content for manual sending
      this.logDirectEmail(dto);
    }
  }

  /**
   * Fallback method to log email content (if notification service is not available)
   */
  private logDirectEmail(dto: SubmitExpertAdviceDto): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Expert Advice Request from ${dto.name}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: this.adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification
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

    // Build contact information display
    const contactInfo: string[] = [];
    if (dto.email) {
      contactInfo.push(`<a href="mailto:${dto.email}">${dto.email}</a>`);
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
              background-color: #8B4513; 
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
            .highlight-cell {
              background-color: #fff3cd;
              border-left: 4px solid #ffc107;
              padding: 15px;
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
            .icon {
              display: inline-block;
              width: 20px;
              height: 20px;
              margin-right: 8px;
              vertical-align: middle;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Expert Advice Request</h2>
              <p>Not sure where to start? We have Expert Advice to Get you started.</p>
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">Name:</td>
                  <td class="value-cell"><strong>${dto.name}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Contact (${contactLabel}):</td>
                  <td class="value-cell">${contactDisplay}</td>
                </tr>
                <tr>
                  <td class="label-cell">Group Size:</td>
                  <td class="value-cell">We are a group of <strong>${dto.groupSize}</strong> people</td>
                </tr>
                <tr>
                  <td class="label-cell">Trip Type:</td>
                  <td class="value-cell">This trip is more of a <strong>${dto.tripType}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Side-by-Side (SxS) Experience:</td>
                  <td class="value-cell">When it comes to Side-by-Sides (SxS), we're <strong>${dto.sxsExperience}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Priority:</td>
                  <td class="highlight-cell">What matters most to us is <strong>${dto.priority}</strong></td>
                </tr>
              </table>
              <div class="footer">
                <p>Submitted at: ${submissionDate}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification. Please contact the customer using the provided contact information to provide expert advice.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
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
      booleanToTrueFalse: true,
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
      fetchFn: () => this.expertAdviceRepo.findWithFilters(query),
    });

    return payload;
  }
}
