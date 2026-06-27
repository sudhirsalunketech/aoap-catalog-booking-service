import { NotificationSendTypeEnum, WinstonLogger } from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';

type CouponNotificationAction = 'created' | 'published';

interface CouponFullNotificationPayload {
  couponId: string;
  code: string;
  couponName?: string | null;
  description?: string | null;
  type: string;
  value?: string | number | null;
  status?: string;
  isStackable?: boolean;
  autoApplyAtCheckout?: boolean;
  offerMetadata?: Record<string, unknown> | null;
  createdBy?: string;
  updatedBy?: string;
  redemptionCount?: number;
  activeValidity?: {
    startDate?: string;
    endDate?: string;
    dayRestrictionType?: string | null;
    daysOfWeek?: number[] | null;
  } | null;
  activeRule?: {
    minBookingAmount?: string | number;
    minStayNights?: number;
    minUnits?: number;
    usageLimit?: number;
    perUserLimit?: number;
    dailyCapLimit?: number;
    guestSegment?: string;
    firstTimeBookingOnly?: boolean;
    corporateOnly?: boolean;
    loyaltyTier?: string | null;
  } | null;
  applicability?: Array<{
    scope?: string;
    productId?: string | null;
    propertyId?: string | null;
    categoryId?: string | null;
  }>;
}

@Injectable()
export class PromoCouponsAdminNotificationService {
  private readonly context = PromoCouponsAdminNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
  ) {
    this.notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  notifyCouponChanged(
    action: CouponNotificationAction,
    coupon: CouponFullNotificationPayload,
    actorId = 'catalog-service',
  ): void {
    this.sendAdminNotification(action, coupon, actorId).catch((error) => {
      this.logger.error(
        `Failed to send admin coupon ${action} notification email`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          couponId: coupon.couponId,
          code: coupon.code,
          actorId,
        },
      );
    });
  }

  private async sendAdminNotification(
    action: CouponNotificationAction,
    coupon: CouponFullNotificationPayload,
    actorId: string,
  ): Promise<void> {
    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    if (!adminEmail) {
      this.logger.warn(
        'ADMIN_EMAIL not configured; skipping coupon admin notification',
        this.context,
        { couponId: coupon.couponId, action },
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'NOTIFICATION_URL not configured; skipping coupon admin notification',
        this.context,
        { couponId: coupon.couponId, action },
      );
      return;
    }

    const actionLabel = action === 'created' ? 'Created' : 'Published';
    const couponName = coupon.couponName || coupon.code;
    const subject = `Promo Coupon ${actionLabel}: ${couponName}`;
    const actionAt = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const actionBy = this.formatActionBy(
      coupon.createdBy,
      coupon.updatedBy,
      actorId,
      action,
    );
    const adminLoginUrl = this.resolveAdminLoginUrl();
    const emailContent = this.buildEmailContent();
    const bcc = concernConfig.notificationBcc;

    const validity = coupon.activeValidity;
    const rule = coupon.activeRule;
    const applicabilitySummary = this.formatApplicability(
      coupon.applicability ?? [],
    );

    const keywords = {
      action,
      actionLabel,
      actionBy,
      actionAt,
      couponId: coupon.couponId,
      couponName: couponName || 'N/A',
      couponCode: coupon.code || 'N/A',
      description: coupon.description || 'N/A',
      offerType: this.formatOfferType(coupon.type),
      offerValue: this.formatOfferValue(coupon.type, coupon.value),
      lifecycleStatus: coupon.status || 'N/A',
      stackable: coupon.isStackable ? 'Yes' : 'No',
      autoApply: coupon.autoApplyAtCheckout ? 'Yes' : 'No',
      startDate: this.formatDisplayDate(validity?.startDate),
      endDate: this.formatDisplayDate(validity?.endDate),
      dayRestriction: validity?.dayRestrictionType || 'ANY_DAY',
      minBookingAmount:
        rule?.minBookingAmount != null
          ? `$${Number(rule.minBookingAmount).toFixed(2)}`
          : '$0.00',
      minStayNights: String(rule?.minStayNights ?? 0),
      usageLimit: String(rule?.usageLimit ?? 0),
      perUserLimit: String(rule?.perUserLimit ?? 0),
      dailyCapLimit: String(rule?.dailyCapLimit ?? 0),
      guestSegment: this.formatGuestSegment(rule?.guestSegment),
      applicability: applicabilitySummary,
      redemptionCount: String(coupon.redemptionCount ?? 0),
      offerMetadata: coupon.offerMetadata
        ? JSON.stringify(coupon.offerMetadata)
        : 'N/A',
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
      'Coupon admin notification email sent successfully',
      this.context,
      {
        adminEmail,
        subject,
        couponId: coupon.couponId,
        action,
      },
    );
  }

  private formatOfferType(type: string): string {
    return String(type || '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  private formatOfferValue(
    type: string,
    value?: string | number | null,
  ): string {
    if (value == null || value === '') return 'N/A';
    const t = String(type).toUpperCase();
    const num = Number(value);
    if (Number.isNaN(num)) return String(value);

    const formatted = this.formatNumberWithoutTrailingZeros(num);

    if (t === 'PERCENTAGE') return `${formatted}%`;
    if (t === 'FLAT') return `$${formatted}`;
    return formatted;
  }

  /** e.g. 2026-06-01 → "1 June 2026" */
  private formatDisplayDate(date?: string | null): string {
    if (!date?.trim()) return 'N/A';
    const parsed = new Date(`${date.trim()}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  private formatNumberWithoutTrailingZeros(value: number): string {
    if (Number.isInteger(value)) return String(value);
    return String(parseFloat(value.toFixed(2)));
  }

  private formatActionBy(
    createdBy?: string | null,
    updatedBy?: string | null,
    actorId?: string,
    action: CouponNotificationAction = 'created',
  ): string {
    const creator = createdBy?.trim();
    const updater = updatedBy?.trim();
    const actor = actorId?.trim();

    const raw =
      action === 'published'
        ? updater || creator || actor
        : creator || updater || actor;

    return this.normalizeActorLabel(raw);
  }

  private normalizeActorLabel(actor?: string): string {
    if (!actor) return 'System';

    const normalized = actor.trim().toLowerCase();
    const systemActors = new Set([
      'system',
      'script',
      'cron',
      'catalog-service',
      'catalog_service',
      'n/a',
    ]);

    if (systemActors.has(normalized) || normalized.endsWith('-service')) {
      return 'System';
    }

    return actor.trim();
  }

  private formatGuestSegment(segment?: string): string {
    switch (String(segment ?? 'ALL').toUpperCase()) {
      case 'NEW_GUESTS':
        return 'New Guests Only';
      case 'EXISTING_GUESTS':
        return 'Existing Guests Only';
      default:
        return 'All Resort Visitors';
    }
  }

  private formatApplicability(
    items: CouponFullNotificationPayload['applicability'],
  ): string {
    if (!items?.length) return 'All (no restrictions)';
    return items
      .map((a) => {
        const scope = a.scope || 'UNKNOWN';
        const ref = a.productId || a.propertyId || a.categoryId;
        return ref ? `${scope} #${ref}` : scope;
      })
      .join(', ');
  }

  private buildEmailContent(): string {
    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Promo Coupon {{actionLabel}}</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      A promotion coupon was {{action}} in the admin portal.
    </p>
  </div>
  <div style="padding:30px;">
    <h3 style="margin:0 0 16px 0; font-size:16px; color:#F5A623; border-bottom:2px solid #F5A623; padding-bottom:8px;">Basic Details</h3>
    <table style="width:100%; border-collapse:collapse; margin-bottom:24px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Promotion Name</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{couponName}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Coupon Code</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; font-weight:700; letter-spacing:1px;">{{couponCode}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Description</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{description}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Lifecycle Status</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{lifecycleStatus}}</td>
      </tr>
    </table>

    <h3 style="margin:0 0 16px 0; font-size:16px; color:#F5A623; border-bottom:2px solid #F5A623; padding-bottom:8px;">Offer Type</h3>
    <table style="width:100%; border-collapse:collapse; margin-bottom:24px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Offer Type</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{offerType}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Offer Value</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{offerValue}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Offer Metadata</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; font-size:12px;">{{offerMetadata}}</td>
      </tr>
    </table>

    <h3 style="margin:0 0 16px 0; font-size:16px; color:#F5A623; border-bottom:2px solid #F5A623; padding-bottom:8px;">Applicability</h3>
    <table style="width:100%; border-collapse:collapse; margin-bottom:24px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Scope</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{applicability}}</td>
      </tr>
    </table>

    <h3 style="margin:0 0 16px 0; font-size:16px; color:#F5A623; border-bottom:2px solid #F5A623; padding-bottom:8px;">Eligibility Rules</h3>
    <table style="width:100%; border-collapse:collapse; margin-bottom:24px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Min Booking Amount</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{minBookingAmount}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Min Stay Nights</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{minStayNights}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Guest Segment</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{guestSegment}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Days of Week</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{dayRestriction}}</td>
      </tr>
    </table>

    <h3 style="margin:0 0 16px 0; font-size:16px; color:#F5A623; border-bottom:2px solid #F5A623; padding-bottom:8px;">Usage Limits</h3>
    <table style="width:100%; border-collapse:collapse; margin-bottom:24px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Start Date</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{startDate}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">End Date</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{endDate}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Total Pool Limit</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{usageLimit}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Per Guest Limit</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{perUserLimit}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Daily Cap Limit</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{dailyCapLimit}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Stackable Coupon</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{stackable}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Auto Apply at Checkout</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{autoApply}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Redemptions So Far</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{redemptionCount}}</td>
      </tr>
    </table>

    <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Action</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{actionLabel}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Action By</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{actionBy}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Action At</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{actionAt}}</td>
      </tr>
    </table>

    <p style="margin:0 0 16px 0; color:#666; font-size:13px;">
      This is an automated notification from the promo coupon admin API.
    </p>
    <div style="text-align:center; margin-top: 24px;">
      <a href="{{adminLoginUrl}}" style="display:inline-block; background:#f39a2e; color:#fff; text-decoration:none; font-weight:700; font-size:13px; letter-spacing:0.4px; padding:12px 22px; border-radius:2px;">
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
