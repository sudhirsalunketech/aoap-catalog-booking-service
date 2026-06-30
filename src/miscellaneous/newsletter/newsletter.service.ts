import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { concernConfig } from '@/config/config';
import {
  NewsletterRepo,
  SubscribeNewsletterDto,
  SubscribeNewsletterResponseDto,
  UnsubscribeNewsletterDto,
  UnsubscribeNewsletterResponseDto,
  FilterNewsletterDto,
  WinstonLogger,
  ExportRequestDto,
  PrepareExportOptions,
  ExportRepo,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class NewsletterService {
  private readonly context = NewsletterService.name;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly newsletterRepo: NewsletterRepo,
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

  async subscribeNewsletter(
    dto: SubscribeNewsletterDto,
  ): Promise<SubscribeNewsletterResponseDto> {
    this.logger.log('Processing newsletter subscription...', this.context, {
      name: dto.name,
      email: dto.email,
    });

    try {
      // Save to database (if email exists, update name only; if not, insert new)
      const subscription = await this.newsletterRepo.subscribeNewsletter(dto);

      const response: SubscribeNewsletterResponseDto = {
        success: true,
        message:
          'Thank you for subscribing to our newsletter! You will be the first to learn about new collaborations, exclusive events, and everything happening at AOAP.',
        subscribedAt: subscription.createdAt.toISOString(),
      };

      this.logger.log(
        'Newsletter subscription processed successfully',
        this.context,
        {
          subscribedAt: response.subscribedAt,
          subscriptionId: subscription.subscriptionId,
        },
      );

      // Send email notification to admin in background (fire and forget)
      this.sendAdminNotification(dto).catch((error) => {
        // Log error but don't fail the request
        this.logger.error(
          'Failed to send admin notification email',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { newsletter: dto },
        );
      });

      // Send confirmation email to subscriber in background (fire and forget)
      this.sendClientNotification(dto).catch((error) => {
        this.logger.error(
          'Failed to send newsletter subscription confirmation email to client',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { newsletter: dto },
        );
      });

      // Sync newsletter subscription to connector (GoHighLevel) in background; on success set is_sync=true, on failure log only
      this.syncNewsletterToConnector(subscription).catch((error) => {
        this.logger.error(
          'Newsletter connector sync failed (is_sync not updated)',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            subscriptionId: subscription.subscriptionId,
            email: subscription.email,
          },
        );
      });

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process newsletter subscription',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { newsletter: dto },
      );
      throw error;
    }
  }

  async unsubscribeNewsletter(
    dto: UnsubscribeNewsletterDto,
  ): Promise<UnsubscribeNewsletterResponseDto> {
    this.logger.log('Processing newsletter unsubscribe...', this.context, {
      email: dto.email,
    });

    try {
      // Update database to set is_active = false
      const subscription = await this.newsletterRepo.unsubscribeNewsletter(
        dto.email,
      );

      const response: UnsubscribeNewsletterResponseDto = {
        success: true,
        message: 'You have been successfully unsubscribed from our newsletter.',
        unsubscribedAt: subscription
          ? subscription.updatedAt.toISOString()
          : new Date().toISOString(),
      };

      this.logger.log(
        'Newsletter unsubscribe processed successfully',
        this.context,
        {
          unsubscribedAt: response.unsubscribedAt,
          email: dto.email,
        },
      );

      // Send email notification to admin (backend-side flag, always true)
      const shouldSendEmail = true;
      if (shouldSendEmail) {
        this.sendUnsubscribeAdminNotification(dto).catch((error) => {
          // Log error but don't fail the request
          this.logger.error(
            'Failed to send admin notification email',
            error instanceof Error ? error.stack : String(error),
            this.context,
            { unsubscribe: dto },
          );
        });
      }

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process newsletter unsubscribe',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { unsubscribe: dto },
      );
      throw error;
    }
  }

  /**
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(
    dto: SubscribeNewsletterDto,
  ): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('newsletter');
    if (!adminEmail) {
      this.logger.warn(
        'Newsletter form admin email not configured; skipping admin notification',
        this.context,
        { email: dto.email },
      );
      this.logDirectEmail(dto, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();

    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Newsletter Subscription from ${dto.name}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject,
            content: emailContent,
            keywords: {
              name: dto.name,
              email: dto.email,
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
            errorResponse,
            requestPayload: {
              to: [adminEmail],
              type: 'EMAIL',
              subject: `New Newsletter Subscription from ${dto.name}`,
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
   * Send confirmation email to the newsletter subscriber
   */
  private async sendClientNotification(
    dto: SubscribeNewsletterDto,
  ): Promise<void> {
    if (!dto.email) {
      this.logger.warn(
        'Skipping newsletter client confirmation email - no email provided',
        this.context,
      );
      return;
    }

    if (this.notificationServiceUrl) {
      try {
        // For clients, use a simpler confirmation template (admin email keeps full table)
        const emailContent = this.buildClientEmailContent(dto);
        const subject = 'You are subscribed to the AOAP Newsletter';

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
          'Newsletter subscription confirmation email sent to client',
          this.context,
          { clientEmail: dto.email, subject },
        );
      } catch (error: any) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send newsletter confirmation via notification service',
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
  }

  /**
   * Fallback method to log email content (if notification service is not available)
   */
  private logDirectEmail(
    dto: SubscribeNewsletterDto,
    adminEmail: string,
  ): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Newsletter Subscription from ${dto.name}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification (same structure as contact.service buildEmailContent)
   */
  private buildEmailContent(dto: SubscribeNewsletterDto): string {
    const subscriptionDate = new Date().toLocaleString('en-US', {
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
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Newsletter Subscription</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      Subscribe to our newsletter and be the first to learn about new collaborations, exclusive events, and everything happening at AOAP.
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
          Email:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <a href="mailto:${dto.email}" style="color:#007bff; text-decoration:none;">${dto.email}</a>
        </td>
      </tr>
    </table>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${subscriptionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated notification. The subscriber has been added to the newsletter mailing list.
      </p>
    </div>

  </div>

</div>
    `;
  }

  /**
   * Build simpler HTML email content for client newsletter confirmation
   */
  private buildClientEmailContent(dto: SubscribeNewsletterDto): string {
    const subscriptionDate = new Date().toLocaleString('en-US', {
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
    <h2 style="margin:0; font-size:24px; font-weight:600;">Welcome to the AOAP Newsletter</h2>
  </div>

  <div style="padding:30px;">
    <p style="font-size:16px; margin:0 0 16px 0;">Hi ${name},</p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      Thank you for subscribing to our newsletter. You’ll be the first to hear about new collaborations, exclusive events,
      and everything happening at <strong>AOAP</strong>.
    </p>

    <p style="font-size:16px; margin:0 0 16px 0;">
      We’ll only send you updates that are relevant and interesting. You can unsubscribe at any time using the link in our emails.
    </p>

    <p style="font-size:16px; margin:24px 0 8px 0;">
      Warm regards,<br />
      <strong>The AOAP Team</strong>
    </p>

    <div style="margin-top:24px; padding-top:12px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Subscribed at: ${subscriptionDate}</p>
    </div>
  </div>

</div>
    `;
  }

  /**
   * Send email notification to admin for unsubscribe in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendUnsubscribeAdminNotification(
    dto: UnsubscribeNewsletterDto,
  ): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('newsletter');
    if (!adminEmail) {
      this.logger.warn(
        'Newsletter form admin email not configured; skipping unsubscribe admin notification',
        this.context,
        { email: dto.email },
      );
      this.logUnsubscribeDirectEmail(dto, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();

    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildUnsubscribeEmailContent(dto);
        const subject = `Newsletter Unsubscribe: ${dto.email}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject,
            content: emailContent,
            keywords: {
              email: dto.email,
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
          'Admin unsubscribe notification email sent successfully',
          this.context,
          { adminEmail, subject },
        );
      } catch (error: any) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send unsubscribe notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse,
            requestPayload: {
              to: [adminEmail],
              type: 'EMAIL',
              subject: `Newsletter Unsubscribe: ${dto.email}`,
              hasContent: !!this.buildUnsubscribeEmailContent(dto),
            },
          },
        );
        this.logUnsubscribeDirectEmail(dto, adminEmail);
      }
    } else {
      this.logUnsubscribeDirectEmail(dto, adminEmail);
    }
  }

  /**
   * Fallback method to log email content for unsubscribe (if notification service is not available)
   */
  private logUnsubscribeDirectEmail(
    dto: UnsubscribeNewsletterDto,
    adminEmail: string,
  ): void {
    const emailContent = this.buildUnsubscribeEmailContent(dto);
    const subject = `Newsletter Unsubscribe: ${dto.email}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin unsubscribe notification
   */
  private buildUnsubscribeEmailContent(dto: UnsubscribeNewsletterDto): string {
    const unsubscribeDate = new Date().toLocaleString('en-US', {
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
              background-color: #dc3545; 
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
              <h2>Newsletter Unsubscribe</h2>
              <p>A user has unsubscribed from the Newsletter.</p>
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${dto.email}">${dto.email}</a></td>
                </tr>
              </table>
              <div class="footer">
                <p>Unsubscribed at: ${unsubscribeDate}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification. The user has been unsubscribed from the newsletter mailing list.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  /**
   * Get newsletter subscriptions with filters and pagination
   */
  async getSubscriptionsWithFilters(filterDto: FilterNewsletterDto): Promise<{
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
      const result = await this.newsletterRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((sub) => ({
          subscriptionId: sub.subscriptionId,
          name: sub.name,
          email: sub.email,
          smsConsent: sub.smsConsent,
          privacyConsent: sub.privacyConsent,
          isActive: sub.isActive,
          isSync: sub.isSync,
          createdAt: sub.createdAt.toISOString(),
          updatedAt: sub.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read newsletter subscriptions with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }

  public getNewsletterExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'newsletter_export',
      title: 'Newsletter Export Report',
    };
  }

  async export(query: FilterNewsletterDto, body: ExportRequestDto) {
    const opts = this.getNewsletterExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.newsletterRepo.findWithFilters(query),
    });

    return payload;
  }

  /**
   * Sync newsletter subscription to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates newsletter table is_sync = true. On failure: logs issue only, does not update is_sync.
   */
  private async syncNewsletterToConnector(subscription: {
    subscriptionId: string;
    name: string;
    email: string;
    smsConsent: boolean;
    privacyConsent: boolean;
    isActive: boolean;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping newsletter sync',
        this.context,
        { subscriptionId: subscription.subscriptionId },
      );
      return;
    }

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    const payload = {
      guestId: String(subscription.subscriptionId),
      email: subscription.email,
      isActive: subscription.isActive ?? true,
      source: 'Newsletter Subscription',
      tags: ['newsletter-subscriber'],
      profile: {
        firstName: subscription.name,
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
        await this.newsletterRepo.updateIsSync(subscription.subscriptionId);
        this.logger.log(
          'Newsletter subscription synced to connector successfully; is_sync set to true',
          this.context,
          payload,
        );
      } else {
        this.logger.warn(
          'Connector newsletter sync not successful; is_sync not updated',
          this.context,
          {
            subscriptionId: subscription.subscriptionId,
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
        'Connector newsletter sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          subscriptionId: subscription.subscriptionId,
          email: subscription.email,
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
