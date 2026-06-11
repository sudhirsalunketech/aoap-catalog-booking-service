import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { campaignConfig } from '@/config/config';
import {
  CampaignsRepo,
  CampaignsSubmissionsRepo,
  NotificationSendTypeEnum,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

const NOT_PROVIDED = 'Not provided';

/** AOAP brand colors (matches webportal OfferPromoCodeBox + CTAButton). */
const BRAND_ORANGE = '#F5A039';
const BRAND_PUMPKIN = '#FF6D12';
const BRAND_GREEN = '#2D4937';
const BRAND_CREAM = '#FFF7ED';

type CampaignSubmissionNotificationInput = {
  campaignSubmissionId: string;
  campaignId: string;
  email?: string | null;
  phoneNo?: string | null;
  /** When true, send guest acknowledgement (email capture). */
  sendGuestEmail?: boolean;
};

@Injectable()
export class CampaignsSubmissionsEmailNotificationService {
  private readonly context = CampaignsSubmissionsEmailNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly campaignsRepo: CampaignsRepo,
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      campaignConfig.notificationServiceUrl;
  }

  /**
   * Background admin + optional guest emails for campaign popup submissions.
   */
  scheduleNotification(input: CampaignSubmissionNotificationInput): void {
    this.sendNotifications(input).catch((error) => {
      this.logger.error(
        'Campaign submission email notification failed',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          campaignSubmissionId: input.campaignSubmissionId,
          campaignId: input.campaignId,
        },
      );
    });
  }

  private async sendNotifications(
    input: CampaignSubmissionNotificationInput,
  ): Promise<void> {
    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification URL not configured; skipping campaign email notifications',
        this.context,
        { campaignSubmissionId: input.campaignSubmissionId },
      );
      return;
    }

    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('campaign');
    if (!adminEmail) {
      this.logger.warn(
        'Campaign form admin email not configured; skipping campaign admin email',
        this.context,
        { campaignSubmissionId: input.campaignSubmissionId },
      );
    }

    const bcc = await this.formNotificationConfig.getBcc();

    const [campaign, submissionRow] = await Promise.all([
      this.campaignsRepo.findOneCampaignById(input.campaignId),
      this.campaignsSubmissionsRepo.findOneCampaignsSubmissions(
        input.campaignSubmissionId,
      ),
    ]);

    if (!campaign) {
      this.logger.warn(
        'Campaign not found for email notification; skipping',
        this.context,
        {
          campaignSubmissionId: input.campaignSubmissionId,
          campaignId: input.campaignId,
        },
      );
      return;
    }

    const email = submissionRow.email ?? input.email ?? undefined;
    const phoneNo = submissionRow.phoneNo ?? input.phoneNo ?? undefined;
    const promoCode =
      submissionRow.promoCodeSnapshot ?? campaign.promoCode ?? undefined;
    const receivedAt = this.resolveReceivedAt(
      submissionRow.createdAt,
      submissionRow.updatedAt,
    );

    const context = {
      campaignName: campaign.campaignName,
      email,
      phoneNo,
      promoCode,
      creditAmountDisplay: campaign.creditAmountDisplay,
      campaignEndDate: this.formatCampaignEndDate(campaign.endDate),
      campaignSubmissionId: input.campaignSubmissionId,
      receivedAt,
    };

    if (adminEmail) {
      await this.sendAdminNotification(context, adminEmail, bcc);
    }

    if (input.sendGuestEmail && email) {
      await this.sendGuestNotification(context);
    }
  }

  private async sendAdminNotification(
    context: {
      campaignName: string;
      email?: string;
      phoneNo?: string;
      promoCode?: string;
      creditAmountDisplay?: number | null;
      campaignEndDate: string;
      campaignSubmissionId: string;
      receivedAt: string;
    },
    adminEmail: string,
    bcc: string[] | undefined,
  ): Promise<void> {
    const subject = `New Campaign Submission: ${context.campaignName}`;
    const emailContent = this.buildAdminEmailContent(context);

    try {
      await axios.post(
        `${this.notificationServiceUrl}/api/notification/send`,
        {
          to: [adminEmail],
          bcc,
          type: 'EMAIL',
          subject,
          content: emailContent,
          keywords: {
            campaignName: context.campaignName,
            email: context.email ?? '',
            phoneNo: context.phoneNo ?? '',
            promoCode: context.promoCode ?? '',
            campaignEndDate: context.campaignEndDate,
            campaignSubmissionId: context.campaignSubmissionId,
            receivedAt: context.receivedAt,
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
        'Campaign submission admin email sent successfully',
        this.context,
        {
          adminEmail,
          campaignSubmissionId: context.campaignSubmissionId,
          subject,
        },
      );
    } catch (error: unknown) {
      const axiosError = error as {
        message?: string;
        response?: { status?: number; data?: unknown };
      };
      this.logger.error(
        'Failed to send campaign submission admin email',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          adminEmail,
          campaignSubmissionId: context.campaignSubmissionId,
          error: axiosError.message ?? String(error),
          statusCode: axiosError.response?.status ?? 'N/A',
          errorResponse: axiosError.response?.data ?? null,
        },
      );
    }
  }

  private async sendGuestNotification(context: {
    campaignName: string;
    email?: string;
    phoneNo?: string;
    promoCode?: string;
    creditAmountDisplay?: number | null;
    campaignEndDate: string;
    receivedAt: string;
  }): Promise<void> {
    if (!context.email) return;

    const subject = `Your ${context.campaignName} offer from AOAP`;
    const emailContent = this.buildGuestEmailContent(context);

    try {
      await axios.post(
        `${this.notificationServiceUrl}/api/notification/send`,
        {
          to: [context.email],
          type: 'EMAIL',
          subject,
          content: emailContent,
          keywords: {
            campaignName: context.campaignName,
            email: context.email,
            promoCode: context.promoCode ?? '',
            campaignEndDate: context.campaignEndDate,
          },
          withGeneralTemplate: true,
          sendNotificationTo: NotificationSendTypeEnum.CLIENT,
        },
        {
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' },
        },
      );

      this.logger.log(
        'Campaign submission guest acknowledgement email sent successfully',
        this.context,
        { guestEmail: context.email, subject },
      );
    } catch (error: unknown) {
      const axiosError = error as {
        message?: string;
        response?: { status?: number; data?: unknown };
      };
      this.logger.error(
        'Failed to send campaign submission guest acknowledgement email',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          guestEmail: context.email,
          error: axiosError.message ?? String(error),
          statusCode: axiosError.response?.status ?? 'N/A',
          errorResponse: axiosError.response?.data ?? null,
        },
      );
    }
  }

  private buildAdminEmailContent(context: {
    campaignName: string;
    email?: string;
    phoneNo?: string;
    promoCode?: string;
    creditAmountDisplay?: number | null;
    campaignEndDate: string;
    campaignSubmissionId: string;
    receivedAt: string;
  }): string {
    const creditDisplay =
      context.creditAmountDisplay != null
        ? `$${context.creditAmountDisplay}`
        : NOT_PROVIDED;

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Campaign Submission</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      A visitor submitted the homepage campaign popup on your website.
    </p>
  </div>
  <div style="padding:30px;">
    <table style="width:100%; border-collapse:collapse; margin:0;">
      ${this.tableRow('Campaign', context.campaignName, true)}
      ${this.tableRow('Email', this.formatField(context.email))}
      ${this.tableRow('Phone', this.formatField(context.phoneNo))}
      ${this.tableRow('Promo Code', this.formatField(context.promoCode), true)}
      ${this.tableRow('Credit Amount', creditDisplay)}
      ${this.tableRow('Campaign End Date', context.campaignEndDate)}
      ${this.tableRow('Received', context.receivedAt)}
    </table>
  </div>
</div>`;
  }

  private buildGuestEmailContent(context: {
    campaignName: string;
    email?: string;
    promoCode?: string;
    creditAmountDisplay?: number | null;
    campaignEndDate: string;
  }): string {
    const safeCampaignName = this.escapeHtml(context.campaignName);
    const bookNowUrl =
      this.configService.get<string>('BOOK_NOW_URL') ||
      'https://aoapark.com/listings';
    const promoBox = context.promoCode
      ? this.buildPromoCodeBoxHtml(context.promoCode, bookNowUrl)
      : '';

    const creditBadge =
      context.creditAmountDisplay != null
        ? `
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 24px auto;">
      <tr>
        <td style="background-color:${BRAND_CREAM}; border:1px solid ${BRAND_ORANGE}; border-radius:999px; padding:10px 22px; text-align:center;">
          <span style="font-size:14px; font-weight:700; color:${BRAND_PUMPKIN}; letter-spacing:0.04em;">
            $${context.creditAmountDisplay} AOAP Credit
          </span>
        </td>
      </tr>
    </table>`
        : '';

    const bookNowButton = `
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:28px auto 0 auto;">
      <tr>
        <td style="border-radius:8px; background-color:${BRAND_GREEN};">
          <a href="${this.escapeHtml(bookNowUrl)}" target="_blank" rel="noopener noreferrer"
             style="display:inline-block; padding:14px 32px; font-size:16px; font-weight:700; color:#ffffff; text-decoration:none; letter-spacing:0.02em;">
            Book Now
          </a>
        </td>
      </tr>
    </table>`;

    return `
<div style="max-width:600px; margin:0 auto; background-color:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 4px 16px rgba(0,0,0,0.08); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333333;">

  <div style="background-color:${BRAND_ORANGE}; color:#ffffff; padding:36px 24px; text-align:center;">
    <p style="margin:0 0 8px 0; font-size:13px; letter-spacing:0.18em; text-transform:uppercase; opacity:0.92;">You're in!</p>
    <h1 style="margin:0; font-size:28px; font-weight:700; line-height:1.25;">${safeCampaignName}</h1>
    <p style="margin:14px 0 0 0; font-size:15px; opacity:0.95; max-width:420px; display:inline-block;">
      Welcome to the AOAP club. Use your promo code at checkout and your credit will be applied with your booking.
    </p>
    <p style="margin:12px 0 0 0; font-size:13px; opacity:0.9; letter-spacing:0.04em;">
      Offer valid until <strong>${this.escapeHtml(context.campaignEndDate)}</strong>
    </p>
  </div>

  <div style="padding:32px 24px 36px 24px; text-align:center;">
    <p style="margin:0 0 20px 0; font-size:16px; color:#4b5563;">
      Thank you for signing up. Here is your exclusive offer:
    </p>

    ${creditBadge}
    ${promoBox}

    <p style="margin:24px 0 0 0; font-size:15px; color:#4b5563;">
      We look forward to welcoming you to America's Outdoor Adventure Park.
    </p>

    ${bookNowButton}

    <p style="margin:28px 0 0 0; font-size:15px; color:#6b7280;">
      See you soon,<br/>
      <strong style="color:#111827;">The AOAP Team</strong>
    </p>
  </div>
</div>`;
  }

  /** Centered promo box matching webportal OfferPromoCodeBox. */
  private buildPromoCodeBoxHtml(promoCode: string, bookNowUrl: string): string {
    const safeCode = this.escapeHtml(promoCode);
    const bookHref = `${bookNowUrl}${bookNowUrl.includes('?') ? '&' : '?'}promoCode=${encodeURIComponent(promoCode)}`;

    return `
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto; width:100%; max-width:360px;">
      <tr>
        <td style="border:2px dashed ${BRAND_PUMPKIN}; border-radius:12px; padding:24px 20px; text-align:center; background-color:#ffffff;">
          <p style="margin:0 0 12px 0; font-size:11px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#9ca3af;">
            Your promo code
          </p>
          <p style="margin:0; font-size:26px; font-weight:700; letter-spacing:0.05em; color:${BRAND_PUMPKIN}; -webkit-user-select:all; user-select:all; cursor:text; white-space:nowrap;">
            ${safeCode}
          </p>
          <p style="margin:14px 0 0 0; font-size:12px; color:#6b7280;">
            Tap the code to select and copy it
          </p>
          <p style="margin:10px 0 0 0; font-size:12px;">
            <a href="${this.escapeHtml(bookHref)}" target="_blank" rel="noopener noreferrer"
               style="color:${BRAND_ORANGE}; font-weight:600; text-decoration:underline;">
              Apply code when booking
            </a>
          </p>
        </td>
      </tr>
    </table>`;
  }

  private formatCampaignEndDate(endDate?: Date | string | null): string {
    if (!endDate) return NOT_PROVIDED;
    const date = endDate instanceof Date ? endDate : new Date(endDate);
    if (Number.isNaN(date.getTime())) return NOT_PROVIDED;
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  private tableRow(label: string, value: string, highlight = false): string {
    const safeValue = this.escapeHtml(value);
    return `
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;">
          ${this.escapeHtml(label)}:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${highlight ? `<strong>${safeValue}</strong>` : safeValue}
        </td>
      </tr>`;
  }

  private formatField(value?: string | null): string {
    const normalized = String(value ?? '').trim();
    return normalized.length > 0 ? normalized : NOT_PROVIDED;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private resolveReceivedAt(
    createdAt?: Date | string | null,
    updatedAt?: Date | string | null,
  ): string {
    const latest = [createdAt, updatedAt]
      .map((value) => (value ? new Date(value) : null))
      .filter(
        (date): date is Date => date != null && !Number.isNaN(date.getTime()),
      )
      .sort((a, b) => b.getTime() - a.getTime())[0];

    return (latest ?? new Date()).toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }
}
