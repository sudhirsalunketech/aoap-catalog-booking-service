import {
  ActivityStaffMappingRepo,
  CreateActivityStaffMappingDto,
  FindActivityStaffMappingDto,
  NotificationSendTypeEnum,
  removeAuditFields,
  UpdateActivityStaffMappingDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';

@Injectable()
export class ActivityStaffMappingService {
  private readonly context = ActivityStaffMappingService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly activityStaffMappingRepo: ActivityStaffMappingRepo,
    private readonly config: ConfigService,
  ) {}

  async findAll(dto: FindActivityStaffMappingDto) {
    this.logger.log('Fetching activity staff mappings...', this.context, dto);
    const staffActivityMappings =
      await this.activityStaffMappingRepo.findAll(dto);

    // Flatten product + activity-type labels for API consumers (nested relations stay on `activity`).
    const mappingsWithProductAndActivityTypeNames = staffActivityMappings.map(
      (row) => {
        const activity = row.activity;
        return {
          ...row,
          productName: activity?.product?.name ?? null,
          activityTypeName: activity?.activityType?.name ?? null,
        };
      },
    );

    const cleanedActivityStaffMappingDetail = removeAuditFields(
      mappingsWithProductAndActivityTypeNames,
      [
        'passwordHash',
        'failedAttempts',
        'accountLockExpiry',
        'lastLogin',
        'staff.staffId',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        'isActive',
        'activity.isActive',
        'product.isActive',
        'activityType.isActive',
      ],
    );

    return {
      success: true,
      message: 'Activity staff mappings fetched successfully',
      data: cleanedActivityStaffMappingDetail,
    };
  }

  async create(
    dto: CreateActivityStaffMappingDto & { activityIds?: string[] },
    actorStaffId: string | null,
  ) {
    this.logger.log('Creating activity staff mapping...', this.context, dto);

    const requestedActivityIds = this.normalizeActivityIds(dto);
    if (requestedActivityIds.length > 0) {
      return this.createMultipleForStaff(dto.staffId, requestedActivityIds, actorStaffId);
    }

    const data = await this.activityStaffMappingRepo.create(dto, actorStaffId);
    this.sendActivityStaffMappingNotifications(
      dto.staffId,
      dto.activityId,
      'created',
      actorStaffId,
    ).catch((error) =>
      this.logger.warn(
        'Failed to send activity staff mapping create notifications',
        this.context,
        { error: (error as Error)?.message || String(error) },
      ),
    );

    return {
      success: true,
      message: 'Activity staff mapping created successfully',
      data,
    };
  }

  async update(
    id: string,
    dto: UpdateActivityStaffMappingDto & { activityIds?: string[] },
    actorStaffId: string | null,
  ) {
    this.logger.log('Updating activity staff mapping...', this.context, {
      id,
      ...dto,
    });

    const requestedActivityIds = this.normalizeActivityIds(dto);
    if (requestedActivityIds.length > 0) {
      if (!dto.staffId) {
        throw new BadRequestException(
          'staffId is required when updating multiple activity mappings.',
        );
      }
      return this.syncStaffActivities(dto.staffId, requestedActivityIds, actorStaffId);
    }

    const data = await this.activityStaffMappingRepo.update(
      id,
      dto,
      actorStaffId,
    );
    this.sendActivityStaffMappingNotifications(
      data.staffId,
      data.activityId,
      'updated',
      actorStaffId,
    ).catch((error) =>
      this.logger.warn(
        'Failed to send activity staff mapping update notifications',
        this.context,
        { error: (error as Error)?.message || String(error), id },
      ),
    );

    return {
      success: true,
      message: 'Activity staff mapping updated successfully',
      data,
    };
  }

  private async createMultipleForStaff(
    staffId: string,
    activityIds: string[],
    actorStaffId: string | null,
  ) {
    const createdMappings: unknown[] = [];
    const skippedActivityIds: string[] = [];
    const createdActivityIds: string[] = [];

    for (const activityId of activityIds) {
      try {
        const created = await this.activityStaffMappingRepo.create(
          { staffId, activityId },
          actorStaffId,
        );
        createdMappings.push(created);
        createdActivityIds.push(activityId);
      } catch (error: any) {
        const msg = String(error?.message || '');
        if (msg.includes('Mapping already exists')) {
          skippedActivityIds.push(activityId);
          continue;
        }
        throw error;
      }
    }

    if (createdActivityIds.length > 0) {
      this.sendBulkActivityStaffMappingNotifications(
        staffId,
        createdActivityIds,
        'created',
        actorStaffId,
      ).catch((error) =>
        this.logger.warn(
          'Failed to send bulk activity staff mapping create notifications',
          this.context,
          { error: (error as Error)?.message || String(error), staffId },
        ),
      );
    }

    return {
      success: true,
      message: 'Activity staff mappings created successfully',
      data: {
        staffId,
        createdCount: createdMappings.length,
        skippedCount: skippedActivityIds.length,
        skippedActivityIds,
        mappings: createdMappings,
      },
    };
  }

  private async syncStaffActivities(
    staffId: string,
    activityIds: string[],
    actorStaffId: string | null,
  ) {
    const existingMappings = await this.activityStaffMappingRepo.findAll({ staffId });
    const existingByActivityId = new Map(
      existingMappings.map((m) => [String(m.activityId), m]),
    );
    const requestedSet = new Set(activityIds);

    const created: unknown[] = [];
    const removed: Array<{ id: string; activityId: string }> = [];

    for (const activityId of activityIds) {
      if (existingByActivityId.has(activityId)) {
        continue;
      }
      const createdMapping = await this.activityStaffMappingRepo.create(
        { staffId, activityId },
        actorStaffId,
      );
      created.push(createdMapping);
    }

    for (const mapping of existingMappings) {
      const activityId = String(mapping.activityId);
      if (requestedSet.has(activityId)) {
        continue;
      }
      await this.activityStaffMappingRepo.remove(String(mapping.id));
      removed.push({ id: String(mapping.id), activityId });
    }

    const finalMappings = await this.activityStaffMappingRepo.findAll({ staffId });

    this.sendBulkActivityStaffMappingNotifications(
      staffId,
      activityIds,
      'updated',
      actorStaffId,
    ).catch((error) =>
      this.logger.warn(
        'Failed to send bulk activity staff mapping update notifications',
        this.context,
        { error: (error as Error)?.message || String(error), staffId },
      ),
    );

    return {
      success: true,
      message: 'Activity staff mappings updated successfully',
      data: {
        staffId,
        requestedActivityIds: activityIds,
        createdCount: created.length,
        removedCount: removed.length,
        removed,
        mappings: finalMappings,
      },
    };
  }

  async remove(id: string) {
    this.logger.log('Deleting activity staff mapping...', this.context, { id });
    const data = await this.activityStaffMappingRepo.remove(id);

    return {
      success: true,
      message: 'Activity staff mapping deleted successfully',
      data,
    };
  }

  async sendTestMail(
    staffId: string,
    activityId: string | undefined,
    activityIds: string[] | undefined,
    action: 'created' | 'updated',
    actorStaffId: string | null,
  ) {
    const normalizedActivityIds = this.normalizeActivityIds({
      activityId,
      activityIds,
    });
    if (normalizedActivityIds.length === 0) {
      throw new BadRequestException(
        'activityId or activityIds is required to send test mail.',
      );
    }

    this.logger.log('Sending test activity mapping notification email', this.context, {
      staffId,
      activityId: activityId || null,
      activityIds: normalizedActivityIds,
      action,
      actorStaffId,
    });

    if (normalizedActivityIds.length > 1) {
      await this.sendBulkActivityStaffMappingNotifications(
        staffId,
        normalizedActivityIds,
        action,
        actorStaffId,
      );
    } else {
      await this.sendActivityStaffMappingNotifications(
        staffId,
        normalizedActivityIds[0],
        action,
        actorStaffId,
      );
    }

    return {
      success: true,
      message: 'Test activity staff mapping mail sent successfully',
      data: { staffId, activityIds: normalizedActivityIds, action },
    };
  }

  private async sendActivityStaffMappingNotifications(
    staffId: string,
    activityId: string,
    action: 'created' | 'updated',
    actorStaffId: string | null,
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
    if (!notificationServiceUrl) {
      this.logger.warn(
        'Notification service URL not configured; skipping mapping notifications',
        this.context,
      );
      return;
    }

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    const adminLoginUrl = this.resolveAdminLoginUrl();
    const mappings = await this.activityStaffMappingRepo.findAll({
      staffId,
      activityId,
    });
    const mapping = mappings[0];

    const staffEmail = mapping?.staff?.email;
    const staffName =
      [mapping?.staff?.firstName, mapping?.staff?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Staff';
    const productName = mapping?.activity?.product?.name || 'N/A';
    const activityTypeName = mapping?.activity?.activityType?.name || 'N/A';
    const activityName = productName;
    const activityStartTime = mapping?.activity?.activityStartTime || '';
    const activityEndTime = mapping?.activity?.activityEndTime || '';
    const formattedStartTime = this.formatTimeToAmPm(activityStartTime);
    const formattedEndTime = this.formatTimeToAmPm(activityEndTime);
    const activityTimeSlot =
      formattedStartTime && formattedEndTime
        ? `${formattedStartTime} - ${formattedEndTime}`
        : formattedStartTime || formattedEndTime || 'N/A';
    const activityImages = mapping?.activity?.product?.images || [];
    const activityImageUrl =
      activityImages.find((img) => typeof img === 'string' && img.trim()) || '';

    const keywords = {
      staffName,
      staffId: String(staffId),
      staffEmail: staffEmail || 'N/A',
      activityId: String(activityId),
      activityName,
      productName,
      activityTypeName,
      activityStartTime: formattedStartTime || 'N/A',
      activityEndTime: formattedEndTime || 'N/A',
      activityTimeSlot,
      activityImageUrl: activityImageUrl || 'N/A',
      adminLoginUrl,
      action,
      actorStaffId: actorStaffId || 'system',
    };

    const titleAction = action === 'created' ? 'Created' : 'Updated';
    const staffSubject = 'Activity Access Assigned';
    const adminSubject = `Activity staff mapping ${titleAction}: staff ${staffId}`;

    const detailList = `
      <ul style="margin: 12px 0; padding-left: 20px;">
        <li><strong>Staff:</strong> {{staffName}} (ID: {{staffId}})</li>
        <li><strong>Email:</strong> {{staffEmail}}</li>
        <li><strong>Activity ID:</strong> {{activityId}}</li>
        <li><strong>Activity Name:</strong> {{activityName}}</li>
        <li><strong>Product:</strong> {{productName}}</li>
        <li><strong>Activity Type:</strong> {{activityTypeName}}</li>
        <li><strong>Activity Time Slot:</strong> {{activityTimeSlot}}</li>
        <li><strong>Action:</strong> {{action}}</li>
        <li><strong>Updated by:</strong> {{actorStaffId}}</li>
      </ul>
    `;
    const activityImageBlock = activityImageUrl
      ? `
      <div style="margin: 16px 0;">
        <p style="margin: 0 0 8px 0;"><strong>Activity Image</strong></p>
        <img src="${activityImageUrl}" alt="Activity image" style="max-width: 100%; height: auto; border-radius: 8px; border: 1px solid #ddd;" />
      </div>
    `
      : '';

    const cardImage = activityImageUrl
      ? `<img src="${activityImageUrl}" alt="Activity image" style="width: 140px; height: 100px; object-fit: cover; border-radius: 8px; border: 1px solid #e8e8e8;" />`
      : `<div style="width: 140px; height: 100px; border-radius: 8px; background: #f3f3f3; border:1px solid #e8e8e8; display:flex; align-items:center; justify-content:center; color:#555; font-size:13px; font-weight:600; text-align:center; padding:8px; line-height:1.3;">{{activityName}}</div>`;

    const commonCard = `
      <div style="display:flex; gap:0; border:1px solid #e7e7e7; border-radius:12px; padding:16px; margin: 16px 0; background:#fcfcfc;">
        <div style="min-width:140px; padding-top:4px; margin-right:22px;">${cardImage}</div>
        <div style="flex:1; min-width:0; padding-top:2px; margin-left:2px;">
          <div style="font-size:20px; font-weight:700; color:#212121;">{{activityName}}</div>
          <div style="color:#777; font-size:13px; margin-top:8px; margin-bottom:2px;">All inclusive activity</div>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;">
            <tr>
              <td style="padding-right:34px; padding-bottom:12px; vertical-align:top;">
                <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">ACTIVITY TYPE</div>
                <div style="font-size:15px; color:#222; font-weight:700; margin-top:4px;">{{activityTypeName}}</div>
              </td>
              <td style="padding-bottom:12px; vertical-align:top;">
                <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">TIME SLOT</div>
                <div style="font-size:15px; color:#222; font-weight:700; white-space:nowrap; margin-top:4px;">{{activityTimeSlot}}</div>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="vertical-align:top; padding-top:2px;">
                <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">ASSIGNED BY</div>
                <div style="font-size:15px; color:#222; font-weight:700; margin-top:4px;">Admin</div>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `;

    const staffCtaSection = `
      <div style="margin-top: 18px;">
        <div style="background:#f6f1df; border-left:4px solid #f39a2e; border-radius:8px; padding:14px 16px; color:#4a4a4a;">
          <div style="font-size:22px; font-weight:700; margin-bottom:4px;">Need access?</div>
          <div style="font-size:14px; color:#666;">Use the admin panel to view full activity details and manage assignments.</div>
        </div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin-top:16px;">
          <tr>
            <td style="padding-right:8px;">
              <a href="${adminLoginUrl}" style="display:block; text-align:center; background:#f39a2e; color:#fff; text-decoration:none; font-weight:700; font-size:13px; letter-spacing:1px; padding:12px 10px; border-radius:10px;">
                ADMIN PANEL LOGIN
              </a>
            </td>
            <td style="padding-left:8px;">
              <a href="${adminLoginUrl}" style="display:block; text-align:center; background:#ffffff; color:#7d8593; text-decoration:none; font-weight:700; font-size:13px; letter-spacing:1px; padding:12px 10px; border-radius:10px; border:1px solid #e2e5ea;">
                VIEW DETAILS
              </a>
            </td>
          </tr>
        </table>
      </div>
    `;

    const adminCta = `
      <div style="text-align:center; margin-top: 24px;">
        <a href="${adminLoginUrl}" style="display:inline-block; background:#f39a2e; color:#fff; text-decoration:none; font-weight:700; font-size:13px; letter-spacing:0.4px; padding:12px 22px; border-radius:2px;">
          GO TO ADMIN LOGIN
        </a>
      </div>
    `;

    const staffHtml = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 660px; margin: 0 auto; padding: 24px;">
            <div style="text-align:center; color:#7a7a7a; font-size:14px;">Hello, {{staffName}}</div>
            <h2 style="text-align:center; margin: 8px 0 6px; color: #212121; font-size: 34px; font-weight: 600;">Activity Access <span style="color:#f39a2e; font-style:italic;">Assigned</span></h2>
            <p style="color:#666; margin: 12px 0 8px 0;">We would like to inform you that access has been granted for a specific activity through the admin panel.</p>
            <p style="color:#666; margin: 0 0 14px 0;">You are now assigned to handle the following activity:</p>
            ${commonCard}
            ${staffCtaSection}
            <p style="margin-top: 14px;">Please log in to the admin panel to view complete details and manage your assigned activity.</p>
            <p style="margin-top: 10px;">Kindly ensure that the activity is handled as per the schedule. If you have any questions or need clarification, please contact the admin team.</p>
            <p style="margin-top: 12px;">Thank you for your cooperation.</p>
          </div>
        </body>
      </html>
    `;

    const adminHtml = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 660px; margin: 0 auto; padding: 24px;">
            <div style="text-align:center; color:#7a7a7a; font-size:14px;">AOAP Admin Notification</div>
            <h2 style="text-align:center; margin: 8px 0 6px; color: #212121; font-size: 34px; font-weight: 600;">Activity mapping is <span style="color:#f39a2e; font-style:italic;">${titleAction}</span></h2>
            <p style="text-align:center; color:#666; margin:0 0 14px 0;">A staff mapping was {{action}}. Review details below.</p>
            ${commonCard}
            ${detailList}
            ${adminCta}
            <p style="font-size: 12px; color: #777;">Internal notification - automated message.</p>
          </div>
        </body>
      </html>
    `;

    const baseHeaders = {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    };

    const tasks: Promise<unknown>[] = [];

    if (staffEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [staffEmail],
            type: 'EMAIL',
            subject: staffSubject,
            content: staffHtml,
            keywords,
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.CLIENT,
          },
          baseHeaders,
        ),
      );
    } else {
      this.logger.warn(
        'Staff email not found; skipping staff activity mapping notification',
        this.context,
        { staffId, activityId },
      );
    }

    if (adminEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc: concernConfig.notificationBcc,
            type: 'EMAIL',
            subject: adminSubject,
            content: adminHtml,
            keywords,
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          baseHeaders,
        ),
      );
    } else {
      this.logger.warn(
        'ADMIN_EMAIL not configured; skipping admin activity mapping notification',
        this.context,
        { staffId, activityId },
      );
    }

    if (tasks.length === 0) {
      return;
    }

    await Promise.all(tasks);
    this.logger.log('Activity mapping notifications sent successfully', this.context, {
      staffId,
      activityId,
      action,
      staffEmail: staffEmail || null,
      adminEmail: adminEmail || null,
    });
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

  private formatTimeToAmPm(rawTime: string): string {
    const input = (rawTime || '').trim();
    if (!input) return '';

    // Supports HH:mm and HH:mm:ss inputs from DB time columns.
    const match = input.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return input;

    const hour = Number(match[1]);
    const minute = match[2];
    if (Number.isNaN(hour) || hour < 0 || hour > 23) return input;

    const suffix = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${String(hour12).padStart(2, '0')}:${minute} ${suffix}`;
  }

  private normalizeActivityIds(dto: {
    activityId?: string;
    activityIds?: string[] | string;
  }): string[] {
    const rawFromArray = Array.isArray(dto.activityIds)
      ? dto.activityIds
      : typeof dto.activityIds === 'string'
        ? [dto.activityIds]
        : [];
    const raw = [...rawFromArray, ...(dto.activityId ? [dto.activityId] : [])];
    const normalized = raw
      .map((x) => String(x || '').trim())
      .filter(Boolean);
    return Array.from(new Set(normalized));
  }

  private async sendBulkActivityStaffMappingNotifications(
    staffId: string,
    activityIds: string[],
    action: 'created' | 'updated',
    actorStaffId: string | null,
  ): Promise<void> {
    const ids = Array.from(new Set(activityIds.map((x) => String(x).trim()).filter(Boolean)));
    if (ids.length === 0) return;

    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
    if (!notificationServiceUrl) return;

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    const adminLoginUrl = this.resolveAdminLoginUrl();
    const allStaffMappings = await this.activityStaffMappingRepo.findAll({ staffId });
    const mappingByActivityId = new Map(
      allStaffMappings.map((m) => [String(m.activityId), m]),
    );
    const selectedMappings = ids
      .map((id) => mappingByActivityId.get(id))
      .filter(Boolean);
    if (selectedMappings.length === 0) return;

    const first = selectedMappings[0];
    const staffEmail = first?.staff?.email || '';
    const staffName =
      [first?.staff?.firstName, first?.staff?.lastName].filter(Boolean).join(' ').trim() ||
      'Staff';

    const cardsHtml = selectedMappings
      .map((m) => {
        const activityName = m?.activity?.product?.name || `Activity ${m?.activityId}`;
        const activityTypeName = m?.activity?.activityType?.name || 'N/A';
        const activityImageUrl =
          m?.activity?.product?.images?.find(
            (img: unknown) => typeof img === 'string' && img.trim(),
          ) || '';
        const slot = [
          this.formatTimeToAmPm(m?.activity?.activityStartTime || ''),
          this.formatTimeToAmPm(m?.activity?.activityEndTime || ''),
        ]
          .filter(Boolean)
          .join(' - ') || 'N/A';

        const cardImage = activityImageUrl
          ? `<img src="${activityImageUrl}" alt="Activity image" style="width: 140px; height: 100px; object-fit: cover; border-radius: 8px; border: 1px solid #e8e8e8;" />`
          : `<div style="width: 140px; height: 100px; border-radius: 8px; background: #f3f3f3; border:1px solid #e8e8e8; display:flex; align-items:center; justify-content:center; color:#555; font-size:13px; font-weight:600; text-align:center; padding:8px; line-height:1.3;">${activityName}</div>`;

        return `
          <div style="display:flex; gap:0; border:1px solid #e7e7e7; border-radius:12px; padding:16px; margin: 14px 0; background:#fcfcfc;">
            <div style="min-width:140px; padding-top:4px; margin-right:22px;">${cardImage}</div>
            <div style="flex:1; min-width:0; padding-top:2px; margin-left:2px;">
              <div style="font-size:20px; font-weight:700; color:#212121;">${activityName}</div>
              <div style="color:#777; font-size:13px; margin-top:8px; margin-bottom:2px;">All inclusive activity</div>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;">
                <tr>
                  <td style="padding-right:34px; padding-bottom:12px; vertical-align:top;">
                    <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">ACTIVITY TYPE</div>
                    <div style="font-size:15px; color:#222; font-weight:700; margin-top:4px;">${activityTypeName}</div>
                  </td>
                  <td style="padding-bottom:12px; vertical-align:top;">
                    <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">TIME SLOT</div>
                    <div style="font-size:15px; color:#222; font-weight:700; white-space:nowrap; margin-top:4px;">${slot}</div>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="vertical-align:top; padding-top:2px;">
                    <div style="font-size:11px; color:#9a9a9a; letter-spacing:0.6px;">ASSIGNED BY</div>
                    <div style="font-size:15px; color:#222; font-weight:700; margin-top:4px;">Admin</div>
                  </td>
                </tr>
              </table>
            </div>
          </div>
        `;
      })
      .join('');

    const staffSubject = 'Activity Access Assigned - Multiple Activities';
    const adminSubject = `Activity staff mappings ${action}: staff ${staffId} (${selectedMappings.length} activities)`;
    const staffHtml = `
      <html><body style="font-family:Arial,sans-serif; color:#333; line-height:1.6;">
        <div style="max-width:700px; margin:0 auto; padding:20px;">
          <h2 style="margin:0 0 8px 0;">Hello, ${staffName}</h2>
          <p>You are assigned to handle multiple activities. Please review details below:</p>
          ${cardsHtml}
          <p style="margin-top:14px;">Assigned by: Admin</p>
          <p><a href="${adminLoginUrl}" style="display:inline-block;background:#f39a2e;color:#fff;text-decoration:none;font-weight:700;padding:10px 16px;border-radius:8px;">ADMIN PANEL LOGIN</a></p>
        </div>
      </body></html>
    `;

    const adminHtml = `
      <html><body style="font-family:Arial,sans-serif; color:#333; line-height:1.6;">
        <div style="max-width:700px; margin:0 auto; padding:20px;">
          <h2 style="margin:0 0 8px 0;">Activity mappings ${action}</h2>
          <p><strong>Staff:</strong> ${staffName} (ID: ${staffId})</p>
          ${cardsHtml}
          <p style="margin-top:14px;">Updated by: ${actorStaffId || 'system'}</p>
        </div>
      </body></html>
    `;

    const tasks: Promise<unknown>[] = [];
    if (staffEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [staffEmail],
            type: 'EMAIL',
            subject: staffSubject,
            content: staffHtml,
            keywords: { staffName },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.CLIENT,
          },
          { timeout: 10000, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    if (adminEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc: concernConfig.notificationBcc,
            type: 'EMAIL',
            subject: adminSubject,
            content: adminHtml,
            keywords: { staffName, staffId: String(staffId) },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          { timeout: 10000, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    if (tasks.length > 0) await Promise.all(tasks);
  }
}
