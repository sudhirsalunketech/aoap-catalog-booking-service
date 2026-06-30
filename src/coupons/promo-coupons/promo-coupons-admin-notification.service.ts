import {
  Category,
  NotificationSendTypeEnum,
  ProductCatalogMaster,
  PropertyMaster,
  StaffUser,
  SubCategory,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import { In, Repository } from 'typeorm';
import { concernConfig } from '@/config/config';
import { resolveAdminCouponListUrl } from '@/common/admin-portal-url.util';

type CouponNotificationAction = 'created' | 'updated' | 'deleted' | 'published';

const COUPON_ACTION_META: Record<
  CouponNotificationAction,
  { label: string; badge: string; headerGradient: string }
> = {
  created: {
    label: 'Created',
    badge:
      '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">New Draft</span>',
    headerGradient: 'linear-gradient(135deg,#ea580c 0%,#f59e0b 100%)',
  },
  updated: {
    label: 'Updated',
    badge:
      '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">Updated</span>',
    headerGradient: 'linear-gradient(135deg,#2563eb 0%,#3b82f6 100%)',
  },
  deleted: {
    label: 'Deleted',
    badge:
      '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">Deleted</span>',
    headerGradient: 'linear-gradient(135deg,#dc2626 0%,#ef4444 100%)',
  },
  published: {
    label: 'Published',
    badge:
      '<span style="display:inline-block;background:rgba(255,255,255,0.22);color:#fff;font-size:11px;font-weight:700;letter-spacing:0.8px;padding:5px 12px;border-radius:999px;text-transform:uppercase;border:1px solid rgba(255,255,255,0.35);">Now Live</span>',
    headerGradient: 'linear-gradient(135deg,#059669 0%,#10b981 100%)',
  },
};

const APPLICABILITY_ACTIVITY_LABELS: Record<string, string> = {
  FISHING_EXCURSION: 'Fishing Excursion',
  SHOOTING_EXPERIENCE: 'Shooting Experience',
  DIRT_BIKE_ADVENTURE: 'Dirt Bike Adventure',
  BUGGY_RACING: 'Buggy Racing',
};

const APPLICABILITY_FOOD_LABELS: Record<string, string> = {
  BREAKFAST: 'Breakfast',
  WELCOME_MEAL: 'Welcome Meal',
  BUFFET_DINNER: 'Buffet Dinner',
  KIDS_MEAL: 'Kids Meal',
};

const APPLICABILITY_CATEGORY_LABELS: Record<string, string> = {
  ...APPLICABILITY_ACTIVITY_LABELS,
  ...APPLICABILITY_FOOD_LABELS,
};

const OFFER_TYPE_UI: Record<
  string,
  {
    title: string;
    description: string;
    icon: string;
    iconBg: string;
    iconColor: string;
  }
> = {
  PERCENTAGE: {
    title: 'Percentage Discount',
    description: 'Discount by percentage.',
    icon: '%',
    iconBg: '#eff6ff',
    iconColor: '#2563eb',
  },
  FLAT: {
    title: 'Flat Discount',
    description: 'Fixed amount off.',
    icon: '$',
    iconBg: '#ecfdf5',
    iconColor: '#16a34a',
  },
  FREE_ACTIVITY: {
    title: 'Free Activity',
    description: 'Complimentary experience.',
    icon: '✦',
    iconBg: '#fff7ed',
    iconColor: '#ea580c',
  },
  LOYALTY_CREDITS: {
    title: 'Loyalty Credits',
    description: 'Spendable resort credit.',
    icon: '◆',
    iconBg: '#f5f3ff',
    iconColor: '#7c3aed',
  },
  FREE_MEAL: {
    title: 'Free Meal',
    description: 'Complimentary dining.',
    icon: '⌘',
    iconBg: '#fdf2f8',
    iconColor: '#db2777',
  },
};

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
    categoryCode?: string | null;
  }>;
}

@Injectable()
export class PromoCouponsAdminNotificationService {
  private readonly context = PromoCouponsAdminNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
    @InjectRepository(ProductCatalogMaster, 'postgres')
    private readonly productRepo: Repository<ProductCatalogMaster>,
    @InjectRepository(PropertyMaster, 'postgres')
    private readonly propertyRepo: Repository<PropertyMaster>,
    @InjectRepository(Category, 'postgres')
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(SubCategory, 'postgres')
    private readonly subCategoryRepo: Repository<SubCategory>,

    @InjectRepository(StaffUser, 'postgres')
    private readonly staffUserRepo: Repository<StaffUser>,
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

    const actionMeta = COUPON_ACTION_META[action];
    const actionLabel = actionMeta.label;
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
    const actionBy = await this.formatActionBy(
      coupon.createdBy,
      coupon.updatedBy,
      actorId,
      action,
    );
    const adminLoginUrl = resolveAdminCouponListUrl(this.config);
    const emailContent = this.buildEmailContent();
    const bcc = concernConfig.notificationBcc;

    const validity = coupon.activeValidity;
    const rule = coupon.activeRule;
    const applicabilitySummary = await this.formatApplicability(
      coupon.applicability ?? [],
    );
    const applicabilityHtml = await this.formatApplicabilityHtml(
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
      coupon.value,
      coupon.offerMetadata,
    );
    const offerTypeBadge = this.buildOfferTypeBadge(offerTypeRaw);
    const offerReferenceSummary = this.buildOfferReferenceSummary(
      offerTypeRaw,
      coupon.value,
      coupon.offerMetadata,
      applicabilitySummary,
    );
    const statusBadge = this.buildStatusBadge(coupon.status, action);
    const actionBadge = actionMeta.badge;
    const headerGradient = actionMeta.headerGradient;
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
      headerGradient,
      couponName: couponName || 'N/A',
      couponCode: coupon.code || 'N/A',
      description: coupon.description || 'No description provided',
      offerType: this.formatOfferType(coupon.type),
      offerTypeLabel: this.formatOfferTypeLabel(offerTypeRaw),
      offerTypeDescription,
      offerTypeBadge,
      offerReferenceSummary,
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
      applicability: applicabilityHtml,
      applicabilityText: applicabilitySummary,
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

  private async formatActionBy(
    createdBy?: string | null,
    updatedBy?: string | null,
    actorId?: string,
    action: CouponNotificationAction = 'created',
  ): Promise<string> {
    const creator = createdBy?.trim();
    const updater = updatedBy?.trim();
    const actor = actorId?.trim();

    const raw =
      action === 'created'
        ? creator || updater || actor
        : updater || creator || actor;

    return this.normalizeActorLabel(await this.resolveStaffDisplayName(raw));
  }

  private async resolveStaffDisplayName(
    actor?: string,
  ): Promise<string | undefined> {
    const raw = actor?.trim();
    if (!raw || !/^\d+$/.test(raw)) {
      return raw;
    }

    const staffUser = await this.staffUserRepo.findOne({
      where: { staffId: raw },
      select: ['firstName', 'lastName', 'email'],
    });
    if (!staffUser) {
      return raw;
    }

    const fullName = [staffUser.firstName, staffUser.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return fullName || staffUser.email || raw;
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

  private async formatApplicability(
    items: CouponFullNotificationPayload['applicability'],
  ): Promise<string> {
    const labels = await this.resolveApplicabilityLabels(items);
    if (!labels.length) return 'All products & categories';
    return labels.join(' · ');
  }

  private async formatApplicabilityHtml(
    items: CouponFullNotificationPayload['applicability'],
  ): Promise<string> {
    const labels = await this.resolveApplicabilityLabels(items);
    if (!labels.length) {
      return '<span style="display:inline-block;background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600;">All checkout categories</span>';
    }
    return labels
      .map(
        (label) =>
          `<span style="display:inline-block;background:#fff7ed;color:#9a3412;border:1px solid #fed7aa;border-radius:999px;padding:5px 12px;margin:0 8px 8px 0;font-size:12px;font-weight:600;">${this.escapeHtml(label)}</span>`,
      )
      .join('');
  }

  private async resolveApplicabilityLabels(
    items: CouponFullNotificationPayload['applicability'],
  ): Promise<string[]> {
    if (!items?.length) return [];

    const productIds = [
      ...new Set(
        items
          .filter(
            (item) =>
              String(item.scope).toUpperCase() === 'PRODUCT' && item.productId,
          )
          .map((item) => String(item.productId)),
      ),
    ];
    const propertyIds = [
      ...new Set(
        items
          .filter(
            (item) =>
              String(item.scope).toUpperCase() === 'PROPERTY' &&
              item.propertyId,
          )
          .map((item) => String(item.propertyId)),
      ),
    ];
    const categoryCodes = [
      ...new Set(
        items
          .filter(
            (item) =>
              String(item.scope).toUpperCase() === 'CATEGORY' &&
              item.categoryCode,
          )
          .map((item) => String(item.categoryCode).toUpperCase()),
      ),
    ];
    const unresolvedCategoryCodes = categoryCodes.filter(
      (code) => !APPLICABILITY_CATEGORY_LABELS[code],
    );

    const [products, properties, subCategories, categories] = await Promise.all(
      [
        productIds.length
          ? this.productRepo.find({
              where: { productId: In(productIds.map((id) => Number(id))) },
              select: ['productId', 'name'],
            })
          : Promise.resolve([]),
        propertyIds.length
          ? this.propertyRepo.find({
              where: { propertyId: In(propertyIds.map((id) => Number(id))) },
              select: ['propertyId', 'name'],
            })
          : Promise.resolve([]),
        unresolvedCategoryCodes.length
          ? this.subCategoryRepo.find({
              where: { code: In(unresolvedCategoryCodes) },
              select: ['code', 'name'],
            })
          : Promise.resolve([]),
        unresolvedCategoryCodes.length
          ? this.categoryRepo.find({
              where: { code: In(unresolvedCategoryCodes) },
              select: ['code', 'name'],
            })
          : Promise.resolve([]),
      ],
    );

    const productNames = new Map(
      products.map((product) => [String(product.productId), product.name]),
    );
    const propertyNames = new Map(
      properties.map((property) => [
        String(property.propertyId),
        property.name,
      ]),
    );
    const categoryLabelByCode = new Map<string, string>(
      Object.entries(APPLICABILITY_CATEGORY_LABELS),
    );
    for (const subCategory of subCategories) {
      categoryLabelByCode.set(subCategory.code.toUpperCase(), subCategory.name);
    }
    for (const category of categories) {
      categoryLabelByCode.set(category.code.toUpperCase(), category.name);
    }

    return items.map((item) =>
      this.formatApplicabilityItem(
        item,
        productNames,
        propertyNames,
        categoryLabelByCode,
      ),
    );
  }

  private formatApplicabilityItem(
    item: NonNullable<CouponFullNotificationPayload['applicability']>[number],
    productNames: Map<string, string>,
    propertyNames: Map<string, string>,
    categoryLabelByCode: Map<string, string>,
  ): string {
    const scope = String(item.scope || 'UNKNOWN').toUpperCase();
    if (scope === 'ALL') return 'Entire resort';

    if (scope === 'PRODUCT' && item.productId) {
      const name = productNames.get(String(item.productId));
      return name
        ? `Accommodation: ${name}`
        : `Accommodation (${item.productId})`;
    }

    if (scope === 'PROPERTY' && item.propertyId) {
      const name = propertyNames.get(String(item.propertyId));
      return name ? `Property: ${name}` : `Property (${item.propertyId})`;
    }

    if (scope === 'CATEGORY' && item.categoryCode) {
      const code = String(item.categoryCode).toUpperCase();
      const name =
        categoryLabelByCode.get(code) ?? this.humanizeApplicabilityCode(code);
      if (APPLICABILITY_ACTIVITY_LABELS[code]) {
        return `Activity: ${name}`;
      }
      if (APPLICABILITY_FOOD_LABELS[code]) {
        return `Food and Drink: ${name}`;
      }
      return `Category: ${name}`;
    }

    return this.formatScopeLabel(scope);
  }

  private humanizeApplicabilityCode(code: string): string {
    return code
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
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
    return (
      OFFER_TYPE_UI[String(type).toUpperCase()]?.title ??
      this.formatOfferType(type)
    );
  }

  private describeOfferType(type: string): string {
    return (
      OFFER_TYPE_UI[String(type).toUpperCase()]?.description ??
      'Custom offer configured in the admin portal.'
    );
  }

  private buildOfferTypeBadge(type: string): string {
    const config =
      OFFER_TYPE_UI[String(type).toUpperCase()] ?? OFFER_TYPE_UI.PERCENTAGE;
    return `
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
  <tr>
    <td style="width:52px;vertical-align:middle;padding-right:14px;">
      <div style="width:44px;height:44px;border-radius:999px;background:${config.iconBg};color:${config.iconColor};font-size:20px;font-weight:700;line-height:44px;text-align:center;">${config.icon}</div>
    </td>
    <td style="vertical-align:middle;">
      <p style="margin:0 0 4px;font-size:15px;font-weight:700;color:#111827;">${this.escapeHtml(config.title)}</p>
      <p style="margin:0;font-size:13px;color:#6b7280;">${this.escapeHtml(config.description)}</p>
    </td>
  </tr>
</table>`;
  }

  private buildOfferReferenceSummary(
    type: string,
    value?: string | number | null,
    metadata?: Record<string, unknown> | null,
    applicabilitySummary?: string,
  ): string {
    const normalizedType = String(type).toUpperCase();
    const parts: string[] = [this.formatOfferTypeLabel(normalizedType)];

    if (normalizedType === 'FREE_ACTIVITY') {
      const activity = this.resolveActivityLabel(metadata);
      const qty = Number(metadata?.rewardQuantity ?? 1);
      parts.push(qty > 1 ? `${activity} × ${qty}` : activity);
    } else if (normalizedType === 'FREE_MEAL') {
      parts.push(this.resolveMealLabel(metadata));
    } else if (normalizedType === 'PERCENTAGE' || normalizedType === 'FLAT') {
      const formatted = this.formatOfferValue(normalizedType, value);
      if (formatted !== 'N/A') parts.push(formatted);
    } else if (normalizedType === 'LOYALTY_CREDITS') {
      const formatted = this.formatOfferValue(normalizedType, value);
      if (formatted !== 'N/A') parts.push(formatted);
    }

    if (
      applicabilitySummary &&
      applicabilitySummary !== 'All products & categories'
    ) {
      parts.push(`Applies to: ${applicabilitySummary}`);
    }

    return parts.join(' · ');
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
    value?: string | number | null,
    metadata?: Record<string, unknown> | null,
  ): string {
    const normalizedType = String(type).toUpperCase();
    if (normalizedType === 'PERCENTAGE' || normalizedType === 'FLAT') {
      const formatted = this.formatOfferValue(normalizedType, value);
      return formatted !== 'N/A' ? formatted : '—';
    }
    if (normalizedType === 'LOYALTY_CREDITS') {
      const formatted = this.formatOfferValue(normalizedType, value);
      return formatted !== 'N/A'
        ? `${formatted} · Credits added to guest loyalty balance`
        : 'Credits added to guest loyalty balance';
    }
    if (normalizedType === 'FREE_ACTIVITY') {
      const activity = this.resolveActivityLabel(metadata);
      const qty = Number(metadata?.rewardQuantity ?? 1);
      return `${activity}${qty > 1 ? ` · Quantity: ${qty}` : ''}`;
    }
    if (normalizedType === 'FREE_MEAL') {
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
    return (
      APPLICABILITY_ACTIVITY_LABELS[id] ??
      (this.humanizeApplicabilityCode(id) || 'Activity')
    );
  }

  private resolveMealLabel(metadata?: Record<string, unknown> | null): string {
    const id = String(metadata?.mealVoucherItemId ?? '').toUpperCase();
    return (
      APPLICABILITY_FOOD_LABELS[id] ??
      (this.humanizeApplicabilityCode(id) || 'Meal Voucher')
    );
  }

  private buildStatusBadge(
    status?: string,
    action: CouponNotificationAction = 'created',
  ): string {
    if (action === 'deleted') {
      return '<span style="display:inline-block;background:#fee2e2;color:#991b1b;font-size:11px;font-weight:700;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Deleted · Inactive</span>';
    }

    const normalized = String(status || 'DRAFT').toUpperCase();
    if (normalized === 'PUBLISHED') {
      return '<span style="display:inline-block;background:#dcfce7;color:#166534;font-size:11px;font-weight:700;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Live · Published</span>';
    }
    return '<span style="display:inline-block;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Draft · Not live yet</span>';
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
  <div style="background:{{headerGradient}};padding:28px 24px 24px;text-align:center;color:#fff;">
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
      <p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">Choose the type of offer</p>
      <div style="background:#fff;border:1px solid #fed7aa;border-radius:12px;padding:16px;margin-bottom:16px;">{{offerTypeBadge}}</div>
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">What guests receive</p>
      <p style="margin:0 0 10px;font-size:26px;font-weight:800;color:#9a3412;line-height:1.2;">{{offerHeadline}}</p>
      <p style="margin:0 0 12px;font-size:13px;color:#7c2d12;background:rgba(255,255,255,0.55);border-radius:8px;padding:10px 12px;">{{offerReferenceSummary}}</p>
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
      <div style="line-height:1.8;">{{applicability}}</div>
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
        View Coupon List
      </a>
      <p style="margin:14px 0 0;font-size:11px;color:#9ca3af;">Automated promo coupon notification · AOAP Admin</p>
    </div>
  </div>
</div>`;
  }
}
