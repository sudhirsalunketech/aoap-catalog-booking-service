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

    const offerTypeRaw = String(coupon.type || '').toUpperCase();
    const offerHeadline = this.buildOfferHeadline(
      offerTypeRaw,
      coupon.value,
      coupon.offerMetadata,
    );
    const offerTypeDescription = this.describeOfferType(offerTypeRaw);
    const offerRewardDetail = this.formatOfferRewardDetail(
      offerTypeRaw,
      coupon.offerMetadata,
    );
    const statusBadge = this.buildStatusBadge(coupon.status);
    const actionBadge = this.buildActionBadge(action);
    const dayRestrictionLabel = this.formatDayRestriction(
      validity?.dayRestrictionType,
    );
    const validPeriod = this.formatValidPeriod(
      validity?.startDate,
      validity?.endDate,
    );
    const eligibilitySummary = this.buildEligibilitySummary(rule);
    const usageSummary = this.buildUsageSummary(rule);
    const checkoutFlags = this.buildCheckoutFlags(
      coupon.isStackable,
      coupon.autoApplyAtCheckout,
    );

    const keywords = {
      action,
      actionLabel,
      actionBy,
      actionAt,
      actionBadge,
      couponName: couponName || 'N/A',
      couponCode: coupon.code || 'N/A',
      description: coupon.description || 'No description provided',
      offerType: this.formatOfferType(coupon.type),
      offerTypeLabel: this.formatOfferTypeLabel(offerTypeRaw),
      offerTypeDescription,
      offerHeadline,
      offerValue: this.formatOfferValue(coupon.type, coupon.value),
      offerRewardDetail,
      lifecycleStatus: coupon.status || 'N/A',
      statusBadge,
      stackable: coupon.isStackable ? 'Yes' : 'No',
      autoApply: coupon.autoApplyAtCheckout ? 'Yes' : 'No',
      checkoutFlags,
      startDate: this.formatDisplayDate(validity?.startDate),
      endDate: this.formatDisplayDate(validity?.endDate),
      validPeriod,
      dayRestriction: dayRestrictionLabel,
      minBookingAmount:
        rule?.minBookingAmount != null && Number(rule.minBookingAmount) > 0
          ? `$${Number(rule.minBookingAmount).toFixed(2)}`
          : 'None',
      minStayNights:
        rule?.minStayNights != null && Number(rule.minStayNights) > 0
          ? `${rule.minStayNights} night${Number(rule.minStayNights) === 1 ? '' : 's'}`
          : 'None',
      usageLimit:
        rule?.usageLimit != null && Number(rule.usageLimit) > 0
          ? String(rule.usageLimit)
          : 'Unlimited',
      perUserLimit:
        rule?.perUserLimit != null && Number(rule.perUserLimit) > 0
          ? String(rule.perUserLimit)
          : 'Unlimited',
      dailyCapLimit:
        rule?.dailyCapLimit != null && Number(rule.dailyCapLimit) > 0
          ? String(rule.dailyCapLimit)
          : 'None',
      guestSegment: this.formatGuestSegment(rule?.guestSegment),
      eligibilitySummary,
      usageSummary,
      applicability: applicabilitySummary,
      redemptionCount: String(coupon.redemptionCount ?? 0),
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
    if (!items?.length) return 'All products & categories';
    const scopes = items.map((a) => {
      const scope = String(a.scope || 'UNKNOWN').toUpperCase();
      const ref = a.productId || a.propertyId || a.categoryId;
      if (scope === 'ALL') return 'Entire resort';
      if (ref) return `${this.formatScopeLabel(scope)} (#${ref})`;
      return this.formatScopeLabel(scope);
    });
    return scopes.join(' · ');
  }

  private formatScopeLabel(scope: string): string {
    switch (scope) {
      case 'PRODUCT':
        return 'Specific accommodation/product';
      case 'CATEGORY':
        return 'Category';
      case 'PROPERTY':
        return 'Property';
      default:
        return scope;
    }
  }

  private formatOfferTypeLabel(type: string): string {
    switch (type) {
      case 'PERCENTAGE':
        return 'Percentage Discount';
      case 'FLAT':
        return 'Flat Dollar Off';
      case 'FREE_ACTIVITY':
        return 'Free Activity Reward';
      case 'LOYALTY_CREDITS':
        return 'Loyalty Credits';
      case 'FREE_MEAL':
        return 'Free Meal Voucher';
      default:
        return this.formatOfferType(type);
    }
  }

  private describeOfferType(type: string): string {
    switch (type) {
      case 'PERCENTAGE':
        return 'Guests receive a percentage off the eligible booking total.';
      case 'FLAT':
        return 'Guests receive a fixed dollar amount off the eligible booking total.';
      case 'FREE_ACTIVITY':
        return 'Guests receive a complimentary activity experience.';
      case 'LOYALTY_CREDITS':
        return 'Guests earn loyalty credits applied to their account.';
      case 'FREE_MEAL':
        return 'Guests receive a complimentary meal voucher.';
      default:
        return 'Custom offer configured in the admin portal.';
    }
  }

  private buildOfferHeadline(
    type: string,
    value?: string | number | null,
    metadata?: Record<string, unknown> | null,
  ): string {
    const formattedValue = this.formatOfferValue(type, value);
    switch (type) {
      case 'PERCENTAGE':
        return formattedValue !== 'N/A'
          ? `${formattedValue} OFF`
          : 'Percentage Off';
      case 'FLAT':
        return formattedValue !== 'N/A'
          ? `${formattedValue} OFF`
          : 'Flat Discount';
      case 'LOYALTY_CREDITS':
        return formattedValue !== 'N/A'
          ? `${formattedValue} Loyalty Credits`
          : 'Loyalty Credits';
      case 'FREE_ACTIVITY': {
        const activity = this.resolveActivityLabel(metadata);
        const qty = Number(metadata?.rewardQuantity ?? 1);
        return qty > 1 ? `Free ${activity} × ${qty}` : `Free ${activity}`;
      }
      case 'FREE_MEAL': {
        const meal = this.resolveMealLabel(metadata);
        return `Free ${meal}`;
      }
      default:
        return formattedValue !== 'N/A' ? formattedValue : 'Promo Reward';
    }
  }

  private formatOfferRewardDetail(
    type: string,
    metadata?: Record<string, unknown> | null,
  ): string {
    if (!metadata || type === 'PERCENTAGE' || type === 'FLAT') {
      return '—';
    }
    if (type === 'LOYALTY_CREDITS')
      return 'Credits added to guest loyalty balance';
    if (type === 'FREE_ACTIVITY') {
      const activity = this.resolveActivityLabel(metadata);
      const qty = Number(metadata?.rewardQuantity ?? 1);
      return `${activity}${qty > 1 ? ` · Quantity: ${qty}` : ''}`;
    }
    if (type === 'FREE_MEAL') {
      return this.resolveMealLabel(metadata);
    }
    return '—';
  }

  private resolveActivityLabel(
    metadata?: Record<string, unknown> | null,
  ): string {
    const id = String(
      metadata?.rewardActivityId ?? metadata?.activityId ?? '',
    ).toUpperCase();
    const labels: Record<string, string> = {
      FISHING_EXCURSION: 'Fishing Excursion',
      SHOOTING_EXPERIENCE: 'Shooting Experience',
      DIRT_BIKE_ADVENTURE: 'Dirt Bike Adventure',
      BUGGY_RACING: 'Buggy Racing',
    };
    return labels[id] || id.replace(/_/g, ' ') || 'Activity';
  }

  private resolveMealLabel(metadata?: Record<string, unknown> | null): string {
    const id = String(metadata?.mealVoucherItemId ?? '').toUpperCase();
    const labels: Record<string, string> = {
      BREAKFAST: 'Breakfast',
      WELCOME_MEAL: 'Welcome Meal',
      BUFFET_DINNER: 'Buffet Dinner',
      KIDS_MEAL: 'Kids Meal',
    };
    return labels[id] || id.replace(/_/g, ' ') || 'Meal Voucher';
  }

  private buildStatusBadge(status?: string): string {
    const normalized = String(status || 'DRAFT').toUpperCase();
    if (normalized === 'PUBLISHED') {
      return '<span style="display:inline-block;background:#dcfce7;color:#166534;font-size:11px;font-weight:700;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Live · Published</span>';
    }
    return '<span style="display:inline-block;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Draft · Not live yet</span>';
  }

  private buildActionBadge(action: CouponNotificationAction): string {
    if (action === 'published') {
      return '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">Now Live</span>';
    }
    return '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">Saved as Draft</span>';
  }

  private formatDayRestriction(type?: string | null): string {
    switch (String(type ?? 'ANY_DAY').toUpperCase()) {
      case 'WEEKDAYS':
        return 'Weekdays only (Mon–Fri)';
      case 'WEEKENDS':
        return 'Weekends only (Sat–Sun)';
      case 'CUSTOM':
        return 'Custom days selected';
      default:
        return 'Any day of the week';
    }
  }

  private formatValidPeriod(
    startDate?: string | null,
    endDate?: string | null,
  ): string {
    const start = this.formatDisplayDate(startDate);
    const end = this.formatDisplayDate(endDate);
    if (start === 'N/A' && end === 'N/A') return 'Not set yet';
    if (start === 'N/A') return `Until ${end}`;
    if (end === 'N/A') return `From ${start}`;
    return `${start} → ${end}`;
  }

  private buildEligibilitySummary(
    rule: CouponFullNotificationPayload['activeRule'],
  ): string {
    const parts: string[] = [];
    const minSpend =
      rule?.minBookingAmount != null ? Number(rule.minBookingAmount) : 0;
    const minNights = rule?.minStayNights ?? 0;
    if (minSpend > 0) parts.push(`Min spend $${minSpend.toFixed(2)}`);
    if (minNights > 0) {
      parts.push(`Min stay ${minNights} night${minNights === 1 ? '' : 's'}`);
    }
    parts.push(this.formatGuestSegment(rule?.guestSegment));
    return parts.length ? parts.join(' · ') : 'No minimum requirements';
  }

  private buildUsageSummary(
    rule: CouponFullNotificationPayload['activeRule'],
  ): string {
    const pool =
      rule?.usageLimit != null && Number(rule.usageLimit) > 0
        ? `${rule.usageLimit} total uses`
        : 'Unlimited pool';
    const perGuest =
      rule?.perUserLimit != null && Number(rule.perUserLimit) > 0
        ? `${rule.perUserLimit} per guest`
        : 'Unlimited per guest';
    const daily =
      rule?.dailyCapLimit != null && Number(rule.dailyCapLimit) > 0
        ? `${rule.dailyCapLimit}/day cap`
        : 'No daily cap';
    return `${pool} · ${perGuest} · ${daily}`;
  }

  private buildCheckoutFlags(
    isStackable?: boolean,
    autoApply?: boolean,
  ): string {
    const chips: string[] = [];
    chips.push(
      isStackable
        ? '<span style="display:inline-block;background:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:600;padding:4px 10px;border-radius:999px;margin-right:6px;">✓ Stackable</span>'
        : '<span style="display:inline-block;background:#f3f4f6;color:#6b7280;font-size:11px;font-weight:600;padding:4px 10px;border-radius:999px;margin-right:6px;">Not stackable</span>',
    );
    chips.push(
      autoApply
        ? '<span style="display:inline-block;background:#ecfdf5;color:#047857;font-size:11px;font-weight:600;padding:4px 10px;border-radius:999px;">✓ Auto-apply at checkout</span>'
        : '<span style="display:inline-block;background:#f3f4f6;color:#6b7280;font-size:11px;font-weight:600;padding:4px 10px;border-radius:999px;">Manual code entry</span>',
    );
    return chips.join('');
  }

  private buildEmailContent(): string {
    return `
<div style="max-width:640px;margin:24px auto;background:#f8fafc;border-radius:16px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#1f2937;line-height:1.5;">
  <!-- Header -->
  <div style="background:linear-gradient(135deg,#ea580c 0%,#f59e0b 100%);padding:28px 24px 24px;text-align:center;color:#fff;">
    <div style="margin-bottom:12px;">{{actionBadge}}</div>
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;letter-spacing:-0.3px;">Promo Coupon {{actionLabel}}</h1>
    <p style="margin:0;font-size:14px;opacity:0.92;">{{couponName}}</p>
  </div>

  <div style="padding:24px;">
    <!-- Coupon code + status -->
    <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin-bottom:20px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#9ca3af;">Coupon Code</p>
      <p style="margin:0 0 14px;font-size:28px;font-weight:800;letter-spacing:3px;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">{{couponCode}}</p>
      <div>{{statusBadge}}</div>
    </div>

    <!-- Offer highlight -->
    <div style="background:linear-gradient(135deg,#fff7ed 0%,#ffedd5 100%);border:1px solid #fed7aa;border-radius:12px;padding:22px 20px;margin-bottom:20px;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">What guests receive</p>
      <p style="margin:0 0 10px;font-size:26px;font-weight:800;color:#9a3412;line-height:1.2;">{{offerHeadline}}</p>
      <p style="margin:0 0 14px;font-size:13px;font-weight:600;color:#ea580c;">{{offerTypeLabel}}</p>
      <p style="margin:0 0 12px;font-size:13px;color:#7c2d12;">{{offerTypeDescription}}</p>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;border-top:1px solid #fdba74;font-size:12px;color:#9a3412;width:38%;font-weight:600;">Reward detail</td>
          <td style="padding:8px 0;border-top:1px solid #fdba74;font-size:13px;color:#431407;font-weight:600;">{{offerRewardDetail}}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:12px;color:#9a3412;font-weight:600;">Stored value</td>
          <td style="padding:8px 0;font-size:13px;color:#431407;">{{offerValue}}</td>
        </tr>
      </table>
    </div>

    <!-- Quick stats -->
    <table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin-bottom:20px;">
      <tr>
        <td style="width:50%;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;vertical-align:top;">
          <p style="margin:0 0 4px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#9ca3af;">Valid period</p>
          <p style="margin:0;font-size:13px;font-weight:600;color:#111827;">{{validPeriod}}</p>
          <p style="margin:6px 0 0;font-size:12px;color:#6b7280;">{{dayRestriction}}</p>
        </td>
        <td style="width:50%;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;vertical-align:top;">
          <p style="margin:0 0 4px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#9ca3af;">Usage</p>
          <p style="margin:0;font-size:13px;font-weight:600;color:#111827;">{{usageSummary}}</p>
          <p style="margin:6px 0 0;font-size:12px;color:#6b7280;">{{redemptionCount}} redemption(s) so far</p>
        </td>
      </tr>
    </table>

    <!-- Details sections -->
    <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:16px;">
      <p style="margin:0 0 12px;font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#f59e0b;">① Basic details</p>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:7px 0;font-size:12px;color:#6b7280;width:34%;">Promotion name</td><td style="padding:7px 0;font-size:13px;font-weight:600;color:#111827;">{{couponName}}</td></tr>
        <tr><td style="padding:7px 0;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">Description</td><td style="padding:7px 0;font-size:13px;color:#374151;border-top:1px solid #f3f4f6;">{{description}}</td></tr>
      </table>
    </div>

    <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:16px;">
      <p style="margin:0 0 12px;font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#f59e0b;">② Applicability — where it works</p>
      <p style="margin:0;font-size:14px;font-weight:600;color:#111827;">{{applicability}}</p>
    </div>

    <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:16px;">
      <p style="margin:0 0 12px;font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#f59e0b;">③ Eligibility — who qualifies</p>
      <p style="margin:0 0 10px;font-size:14px;font-weight:600;color:#111827;">{{eligibilitySummary}}</p>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;width:40%;">Guest segment</td><td style="padding:6px 0;font-size:13px;color:#374151;">{{guestSegment}}</td></tr>
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">Min booking amount</td><td style="padding:6px 0;font-size:13px;color:#374151;border-top:1px solid #f3f4f6;">{{minBookingAmount}}</td></tr>
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">Min stay duration</td><td style="padding:6px 0;font-size:13px;color:#374151;border-top:1px solid #f3f4f6;">{{minStayNights}}</td></tr>
      </table>
    </div>

    <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:20px;">
      <p style="margin:0 0 12px;font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#f59e0b;">④ Checkout settings</p>
      <div style="margin-bottom:12px;">{{checkoutFlags}}</div>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;width:40%;">Total pool limit</td><td style="padding:6px 0;font-size:13px;color:#374151;">{{usageLimit}}</td></tr>
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">Per guest limit</td><td style="padding:6px 0;font-size:13px;color:#374151;border-top:1px solid #f3f4f6;">{{perUserLimit}}</td></tr>
        <tr><td style="padding:6px 0;font-size:12px;color:#6b7280;border-top:1px solid #f3f4f6;">Daily cap</td><td style="padding:6px 0;font-size:13px;color:#374151;border-top:1px solid #f3f4f6;">{{dailyCapLimit}}</td></tr>
      </table>
    </div>

    <!-- Audit trail -->
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;margin-bottom:24px;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:4px 0;font-size:11px;color:#9ca3af;width:28%;">Action</td><td style="padding:4px 0;font-size:12px;color:#374151;font-weight:600;">{{actionLabel}} by {{actionBy}}</td></tr>
        <tr><td style="padding:4px 0;font-size:11px;color:#9ca3af;">When</td><td style="padding:4px 0;font-size:12px;color:#374151;">{{actionAt}}</td></tr>
      </table>
    </div>

    <div style="text-align:center;">
      <a href="{{adminLoginUrl}}" style="display:inline-block;background:linear-gradient(135deg,#ea580c,#f59e0b);color:#fff;text-decoration:none;font-weight:700;font-size:13px;letter-spacing:0.3px;padding:14px 28px;border-radius:8px;box-shadow:0 4px 12px rgba(234,88,12,0.25);">
        Open Admin Portal
      </a>
      <p style="margin:14px 0 0;font-size:11px;color:#9ca3af;">Automated promo coupon notification · AOAP Admin</p>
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
