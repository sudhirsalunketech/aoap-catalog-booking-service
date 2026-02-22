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
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class ContactService {
  private readonly context = ContactService.name;
  private readonly adminEmail: string;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly contactFormRepo: ContactFormRepo,
    private readonly exportService: ExportRepo,
  ) {
    // Get admin email from config (env variable or default)
    this.adminEmail =
      this.configService.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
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
    // Use notification service URL from config file
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [dto.email],
            cc: [this.adminEmail],
            bcc: [],
            type: 'EMAIL',
            subject: subject,
            content: emailContent,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              phoneNo: dto.phoneNo,
              email: dto.email,
            },
            withGeneralTemplate: true,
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
              subject: `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`,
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
  private logDirectEmail(dto: SubmitContactDto): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: this.adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification
   */
  private buildEmailContent(dto: SubmitContactDto): string {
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
            .message-cell {
              background-color: #ffffff;
              color: #212529;
              white-space: pre-wrap;
              word-wrap: break-word;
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
              <h2>New Contact Form Submission</h2>
              <p>You have received a new contact form submission from your website.</p>
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">First Name:</td>
                  <td class="value-cell"><strong>${dto.firstName}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Last Name:</td>
                  <td class="value-cell"><strong>${dto.lastName}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${dto.email}">${dto.email}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Phone Number:</td>
                  <td class="value-cell"><a href="tel:${dto.phoneNo}">${dto.phoneNo}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Message:</td>
                  <td class="message-cell">${dto.message.replace(/\n/g, '<br>')}</td>
                </tr>
                <tr>
                  <td class="label-cell">SMS Consent:</td>
                  <td class="value-cell">${dto.smsConsent ? 'Yes' : 'No'}</td>
                </tr>
                <tr>
                  <td class="label-cell">Privacy Policy Consent:</td>
                  <td class="value-cell">${dto.privacyConsent ? 'Yes' : 'No'}</td>
                </tr>
              </table>
              <div class="footer">
                <p>Submitted at: ${submissionDate}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification from the contact form.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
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
      booleanToTrueFalse: true,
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
      fetchFn: () => this.contactFormRepo.findWithFilters(query),
    });

    return payload;
  }
}
