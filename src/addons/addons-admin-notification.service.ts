import {
  AddonResponseDto,
  NotificationSendTypeEnum,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';

type AddonNotificationAction = 'created' | 'updated';

@Injectable()
export class AddonsAdminNotificationService {
  private readonly context = AddonsAdminNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
  ) {
    this.notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  notifyAddonChanged(
    action: AddonNotificationAction,
    addon: AddonResponseDto,
    actorStaffId: string,
  ): void {
    this.sendAdminNotification(action, addon, actorStaffId).catch((error) => {
      this.logger.error(
        `Failed to send admin addon ${action} notification email`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          productId: addon.productId,
          productCode: addon.productCode,
          actorStaffId,
        },
      );
    });
  }

  private async sendAdminNotification(
    action: AddonNotificationAction,
    addon: AddonResponseDto,
    actorStaffId: string,
  ): Promise<void> {
    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    if (!adminEmail) {
      this.logger.warn(
        'ADMIN_EMAIL not configured; skipping addon admin notification',
        this.context,
        { productId: addon.productId, action },
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'NOTIFICATION_URL not configured; skipping addon admin notification',
        this.context,
        { productId: addon.productId, action },
      );
      return;
    }

    const titleAction = action === 'created' ? 'Created' : 'Updated';
    const subject = `Add-on ${titleAction}: ${addon.name} (${addon.productCode})`;
    const emailContent = this.buildEmailContent(action, addon, actorStaffId);
    const bcc = concernConfig.notificationBcc;
    const adminLoginUrl = this.resolveAdminLoginUrl();

    const keywords = {
      action,
      actorStaffId,
      productId: String(addon.productId),
      productCode: addon.productCode,
      name: addon.name,
      description: addon.description || 'N/A',
      maxPeople: String(addon.maxPeople ?? 0),
      isActive: String(addon.isActive),
      isPublished: String(addon.isPublished),
      adminLoginUrl,
    };

    await axios.post(
      `${this.notificationServiceUrl}/api/notification/send`,
      {
        to: [adminEmail],
        ...(bcc?.length ? { bcc } : {}),
        type: 'EMAIL',
        subject,
        content: emailContent,
        keywords,
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.ADMIN,
      },
      {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' },
      },
    );

    this.logger.log(
      'Addon admin notification email sent successfully',
      this.context,
      {
        adminEmail,
        subject,
        productId: addon.productId,
        action,
      },
    );
  }

  private buildEmailContent(
    action: AddonNotificationAction,
    addon: AddonResponseDto,
    actorStaffId: string,
  ): string {
    const titleAction = action === 'created' ? 'Created' : 'Updated';
    const changedAt = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const adminLoginUrl = this.resolveAdminLoginUrl();

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Add-on ${titleAction}</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      A standalone add-on was ${action} in the admin catalog.
    </p>
  </div>
  <div style="padding:30px;">
    <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Product ID</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{productId}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Product Code</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{productCode}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Name</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{name}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Description</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{description}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Max People</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{maxPeople}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Active</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{isActive}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Published</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{isPublished}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Action</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{action}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Updated By (Staff ID)</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{actorStaffId}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Changed At</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">${changedAt}</td>
      </tr>
    </table>
    <p style="margin:0 0 16px 0; color:#666; font-size:13px;">
      This is an automated notification from the add-ons admin API.
    </p>
    <div style="text-align:center; margin-top: 24px;">
      <a href="${adminLoginUrl}" style="display:inline-block; background:#f39a2e; color:#fff; text-decoration:none; font-weight:700; font-size:13px; letter-spacing:0.4px; padding:12px 22px; border-radius:2px;">
        GO TO ADMIN LOGIN
      </a>
    </div>
  </div>
</div>`;
  }

  private resolveAdminLoginUrl(): string {
    const configured =
      this.config.get<string>('ADMIN_LOGIN_URL') ||
      this.config.get<string>('ADMIN_WEB_URL') ||
      this.config.get<string>('WEBPORTAL_ADMIN_URL') ||
      '';
    const normalizedConfigured = this.normalizeAbsoluteUrl(configured);
    if (normalizedConfigured) {
      return normalizedConfigured;
    }

    const websiteUrl = this.normalizeAbsoluteUrl(
      this.config.get<string>('WEBSITE_URL') || '',
    );
    if (websiteUrl) {
      return `${websiteUrl.replace(/\/$/, '')}/admin/login`;
    }

    return '#';
  }

  private normalizeAbsoluteUrl(url: string): string | null {
    const raw = (url || '').trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw)) return `https://${raw}`;
    return null;
  }
}
