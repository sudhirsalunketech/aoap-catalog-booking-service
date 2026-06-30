import {
  NotificationSendTypeEnum,
  ProductBaseRate,
  ProductPriceMatrix,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';

type CatalogPricingNotificationAction = 'created' | 'updated' | 'deleted';

@Injectable()
export class CatalogPricingAdminNotificationService {
  private readonly context = CatalogPricingAdminNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
  ) {
    this.notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  notifyProductBaseRateChanged(
    action: CatalogPricingNotificationAction,
    baseRate: ProductBaseRate,
    actorStaffId: string,
  ): void {
    this.sendNotification(
      'Product Base Rate',
      action,
      {
        recordId: baseRate.baseRateId,
        propertyName: baseRate.productCode?.property?.name,
        categoryName: baseRate.productCode?.category?.name,
        subCategoryName: baseRate.productCode?.subCategory?.name,
        productCodeName: baseRate.productCode?.name,
        productCode: baseRate.productCode?.productCode,
        minRate: String(baseRate.defaultMinRate),
        maxRate: String(baseRate.defaultMaxRate),
        currencyCode: baseRate.currencyCode || 'USD',
        dayType: 'N/A',
        seasonType: 'N/A',
        effectiveStartDate: this.formatDate(baseRate.effectiveStartDate),
        effectiveEndDate: this.formatDate(baseRate.effectiveEndDate),
        status: baseRate.isActive ? 'Active' : 'Inactive',
        actionBy: baseRate.updatedBy?.trim() || actorStaffId || 'N/A',
      },
      actorStaffId,
    ).catch((error) => {
      this.logger.error(
        `Failed to send admin product base rate ${action} notification email`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        { baseRateId: baseRate.baseRateId, action, actorStaffId },
      );
    });
  }

  notifyProductPriceMatrixChanged(
    action: CatalogPricingNotificationAction,
    matrix: ProductPriceMatrix,
    actorStaffId: string,
  ): void {
    this.sendNotification(
      'Product Price Matrix',
      action,
      {
        recordId: matrix.priceMatrixId,
        propertyName: matrix.productCode?.property?.name,
        categoryName: matrix.productCode?.category?.name,
        subCategoryName: matrix.productCode?.subCategory?.name,
        productCodeName: matrix.productCode?.name,
        productCode: matrix.productCode?.productCode,
        minRate: String(matrix.minPrice),
        maxRate: String(matrix.maxPrice),
        currencyCode: matrix.currencyCode || 'USD',
        dayType: matrix.dayType || 'N/A',
        seasonType: matrix.seasonType || 'N/A',
        effectiveStartDate: this.formatDate(matrix.effectiveStartDate),
        effectiveEndDate: this.formatDate(matrix.effectiveEndDate),
        status: matrix.isActive ? 'Active' : 'Inactive',
        actionBy: matrix.updatedBy?.trim() || actorStaffId || 'N/A',
      },
      actorStaffId,
    ).catch((error) => {
      this.logger.error(
        `Failed to send admin product price matrix ${action} notification email`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        { priceMatrixId: matrix.priceMatrixId, action, actorStaffId },
      );
    });
  }

  private async sendNotification(
    entityLabel: string,
    action: CatalogPricingNotificationAction,
    details: {
      recordId: string;
      propertyName?: string;
      categoryName?: string;
      subCategoryName?: string;
      productCodeName?: string;
      productCode?: string;
      minRate: string;
      maxRate: string;
      currencyCode: string;
      dayType: string;
      seasonType: string;
      effectiveStartDate: string;
      effectiveEndDate: string;
      status: string;
      actionBy: string;
    },
    actorStaffId: string,
  ): Promise<void> {
    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    if (!adminEmail) {
      this.logger.warn(
        'ADMIN_EMAIL not configured; skipping catalog pricing admin notification',
        this.context,
        { entityLabel, recordId: details.recordId, action },
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'NOTIFICATION_URL not configured; skipping catalog pricing admin notification',
        this.context,
        { entityLabel, recordId: details.recordId, action },
      );
      return;
    }

    const titleAction =
      action === 'created'
        ? 'Created'
        : action === 'updated'
          ? 'Updated'
          : 'Deleted';
    const productLabel =
      details.productCodeName || details.productCode || details.recordId;
    const subject = `${entityLabel} ${titleAction}: ${productLabel}`;
    const actionAt = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const adminLoginUrl = this.resolveAdminLoginUrl();
    const bcc = concernConfig.notificationBcc;

    const keywords = {
      action,
      actionLabel: titleAction,
      entityLabel,
      recordId: details.recordId,
      actionBy: details.actionBy || actorStaffId || 'N/A',
      actionAt,
      propertyName: details.propertyName || 'N/A',
      categoryName: details.categoryName || 'N/A',
      subCategoryName: details.subCategoryName || 'N/A',
      productCodeName: details.productCodeName || 'N/A',
      productCode: details.productCode || 'N/A',
      minRate: details.minRate,
      maxRate: details.maxRate,
      currencyCode: details.currencyCode,
      dayType: details.dayType,
      seasonType: details.seasonType,
      effectiveStartDate: details.effectiveStartDate,
      effectiveEndDate: details.effectiveEndDate,
      status: details.status,
      adminLoginUrl,
    };

    await axios.post(
      `${this.notificationServiceUrl}/api/notification/send`,
      {
        to: [adminEmail],
        ...(bcc?.length ? { bcc } : {}),
        type: 'EMAIL',
        subject,
        content: this.buildEmailContent(),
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
      'Catalog pricing admin notification email sent successfully',
      this.context,
      { adminEmail, subject, entityLabel, recordId: details.recordId, action },
    );
  }

  private formatDate(value?: Date | string | null): string {
    if (!value) return 'N/A';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  private buildEmailContent(): string {
    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">{{entityLabel}} {{actionLabel}}</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      A catalog pricing record was {{action}} in the admin portal.
    </p>
  </div>
  <div style="padding:30px;">
    <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600; width:35%;">Record ID</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{recordId}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Property</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{propertyName}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Category</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{categoryName}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Sub-category</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{subCategoryName}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Product</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{productCodeName}} ({{productCode}})</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Rate Range</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{minRate}} – {{maxRate}} {{currencyCode}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Day Type</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{dayType}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Season Type</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{seasonType}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Effective Period</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{effectiveStartDate}} → {{effectiveEndDate}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Status</td>
        <td style="padding:10px 12px; border:1px solid #e8e8e8;">{{status}}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px; border:1px solid #e8e8e8; background:#fafafa; font-weight:600;">Action</td>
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
      This is an automated notification from the catalog pricing admin API.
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
