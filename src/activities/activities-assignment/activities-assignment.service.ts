import {
  ActivitiesRepo,
  ActivityAssignment,
  ActivityAssignmentRepo,
  ActivitySlotsRepo,
  BookingGuestsRepo,
  CreateMultipleActivityAssignmentsDto,
  FindActivityAssignmentDataDto,
  FindBookingActivityAssigmentDataDto,
  getPrimaryImageUrl,
  NotificationSendTypeEnum,
  removeAuditFields,
  resolveProductCatalogImages,
  UpdateActivityAssignmentDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';

@Injectable()
export class ActivitiesAssignmentService {
  private readonly context = ActivitiesAssignmentService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly activityAssignmentRepo: ActivityAssignmentRepo,
    private readonly activitiesRepo: ActivitiesRepo,
    private readonly bookingGuestsRepo: BookingGuestsRepo,
    private readonly config: ConfigService,
  ) {}

  async getBookingActivityAssignmentData(
    dto: FindBookingActivityAssigmentDataDto,
  ) {
    this.logger.log(
      'Attempting to found booking activity assignment...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.getBookingActivityAssignmentData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found booking activity assignment data', this.context);

    return {
      success: true,
      message: 'Found booking activity assignment data',
      data: cleanedData,
    };
  }

  async getActivityAssignmentData(dto: FindActivityAssignmentDataDto) {
    this.logger.log(
      'Attempting to found activity assignment data...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.getActivityAssignmentData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found activity assignment data', this.context);

    return {
      success: true,
      message: 'Found activity assignment data',
      data: cleanedData,
    };
  }

  async createActivityAssignment(dto: CreateMultipleActivityAssignmentsDto) {
    this.logger.log(
      'Attempting to create activity assignment data...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.createActivityAssignment(dto);

    const mailStatus = await this.sendGuestActivityScheduledMail(
      dto as any,
      data as any,
      'scheduled',
      'create',
    );

    this.logger.log('Created activity assignment data', this.context, {
      mailStatus,
    });

    return {
      success: true,
      message: 'Created activity assignment data',
      data: data,
      mailStatus,
    };
  }

  private async sendGuestActivityScheduledMail(
    dto: Record<string, any>,
    createdData: Record<string, any>,
    templateVariant: 'scheduled' | 'cancelled' = 'scheduled',
    mailEventType: 'create' | 'update' | 'delete' = 'create',
  ): Promise<{
    status: 'sent' | 'skipped' | 'failed';
    reason?: string;
    email?: string;
    totalRecipients?: number;
    sentCount?: number;
    failedCount?: number;
  }> {
    this.logger.log(
      'Preparing activities-assignment mail dispatch',
      this.context,
      {
        templateVariant,
      },
    );
    const flattened = this.flattenObjects([dto, createdData]);
    let guestEmail = this.pickFirstString(flattened, [
      'guestEmail',
      'email',
      'guest.email',
      'bookingGuest.email',
      'participantEmail',
      'customerEmail',
    ]);
    let guestName =
      this.pickFirstString(flattened, [
        'guestName',
        'firstName',
        'guest.firstName',
        'participantName',
      ]) || 'Guest';

    // DTO usually carries booking-guest IDs in items[].guestId, not email.
    const bookingGuestIds = this.extractBookingGuestIds(dto, createdData);
    this.logger.log('Resolved booking guests for mail dispatch', this.context, {
      templateVariant,
      bookingGuestIds,
      count: bookingGuestIds.length,
    });
    const recipients: Array<{ email: string; guestName: string }> = [];

    for (const bookingGuestId of bookingGuestIds) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const bookingGuest =
          await this.bookingGuestsRepo.findById(bookingGuestId);
        if (bookingGuest !== null) {
          const email = bookingGuest?.email?.trim();
          if (!email) continue;
          const resolvedName =
            [bookingGuest.firstName, bookingGuest.lastName]
              .filter(Boolean)
              .join(' ')
              .trim() || guestName;
          recipients.push({ email, guestName: resolvedName });
        }
      } catch (error) {
        // Ignore lookup errors per guest and continue others.
        this.logger.warn(
          'Failed to resolve booking guest while preparing mail',
          this.context,
          {
            templateVariant,
            bookingGuestId,
            error: error instanceof Error ? error.message : String(error),
          },
        );
      }
    }

    if (!guestEmail && recipients.length > 0) {
      guestEmail = recipients[0].email;
      guestName = recipients[0].guestName;
    }

    if (!guestEmail && recipients.length === 0) {
      const status = {
        status: 'skipped' as const,
        reason: 'guest email not found in payload/response or booking guests',
      };
      this.logger.warn(
        'Skipping activities-assignment notification: guest email not found',
        this.context,
        {
          templateVariant,
          ...status,
          bookingGuestIds,
        },
      );
      return status;
    }

    if (recipients.length === 0 && guestEmail) {
      recipients.push({ email: guestEmail, guestName });
    }

    const activityName =
      this.pickFirstString(flattened, [
        'activityName',
        'activity.name',
        'productName',
        'title',
      ]) || 'Activity';

    const dateText =
      this.pickFirstString(flattened, [
        'activityDate',
        'date',
        'startDate',
        'slotDate',
      ]) || 'N/A';

    const timeText =
      this.pickFirstString(flattened, [
        'time',
        'slotTime',
        'timeRange',
        'startTime',
      ]) || 'N/A';
    let resolvedDateText = dateText;
    let resolvedTimeText = timeText;
    if (
      (!resolvedDateText ||
        resolvedDateText === 'N/A' ||
        !resolvedTimeText ||
        resolvedTimeText === 'N/A') &&
      this.pickFirstString(flattened, ['activitySlotId', 'slotId'])
    ) {
      const slotEnriched = await this.enrichDateTimeFromSlot(
        this.pickFirstString(flattened, ['activitySlotId', 'slotId']) as string,
        resolvedDateText,
      );
      if (slotEnriched.dateText !== 'N/A')
        resolvedDateText = slotEnriched.dateText;
      if (slotEnriched.timeText !== 'N/A')
        resolvedTimeText = slotEnriched.timeText;
    }
    const formattedDateText = this.formatDateForMail(resolvedDateText);
    const formattedTimeText = this.formatTimeRangeForMail(resolvedTimeText);

    const locationText =
      this.pickFirstString(flattened, [
        'location',
        'launchPoint',
        'activityLocation',
      ]) || 'Launch Point';
    let activityImageUrl =
      this.pickFirstString(flattened, [
        'unitImage',
        'unitImageUrl',
        'unit.images.0',
        'activity.unit.images.0',
        'activityImage',
        'activityImageUrl',
        'imageUrl',
        'productImage',
        'product.images.0',
        'activity.product.images.0',
      ]) || '';
    if (!activityImageUrl) {
      activityImageUrl = await this.resolveFallbackImageUrl(flattened);
    }
    const slotsScheduledText = `${Math.max(1, bookingGuestIds.length || 1)} ${
      Math.max(1, bookingGuestIds.length || 1) > 1 ? 'Slots' : 'Slot'
    }`;
    const directionsUrl = 'https://aoapark.com/map';

    const status = templateVariant === 'cancelled' ? 'CANCELLED' : 'SCHEDULED';
    const isCancelled = templateVariant === 'cancelled';
    const statusColor = isCancelled ? '#ef4b5e' : '#2fc870';
    const isUpdateScheduled = mailEventType === 'update' && !isCancelled;
    const headingLine = isUpdateScheduled
      ? 'Your activity has been'
      : 'Your racing clinic activity is';
    const headingStatus = isUpdateScheduled
      ? 'Rescheduled'
      : isCancelled
        ? 'Cancelled.'
        : 'Scheduled';
    const mailSubject = isUpdateScheduled
      ? 'Your activity has been rescheduled'
      : isCancelled
        ? 'Your activity slot is cancelled'
        : 'Your activity slot is scheduled';
    const introLine = isUpdateScheduled
      ? "Your activity details were updated. Here's your latest schedule."
      : "We've locked in your spot at the Racing Clinic.<br/>Everything you need is right here.";
    const noteText = isCancelled
      ? 'If this cancellation was not initiated by you, please contact our support team immediately.'
      : 'Please arrive 15 minutes early to check in and complete your safety briefing.';
    const ctaHeading = isCancelled
      ? 'Ready to reschedule?'
      : 'Need directions?';
    const ctaSubText = isCancelled
      ? "We'd love to have you back on the track. Book a new session anytime."
      : `We're at ${locationText} - find us on the map before you head out.`;
    const ctaButtonText = isCancelled
      ? 'Contact Admin'
      : 'View Maps & Directions';
    const supportEmail =
      this.config.get<string>('SUPPORT_EMAIL') ||
      this.config.get<string>('CONTACT_ADMIN_EMAIL') ||
      this.config.get<string>('ADMIN_EMAIL') ||
      concernConfig.adminEmail ||
      'support@aoapark.com';
    const cancelledCtaUrl = `mailto:${supportEmail}?subject=${encodeURIComponent('Activity Cancellation Support')}&body=${encodeURIComponent(
      `Hello Support Team,\n\nI need help with my cancelled activity booking.\n\nActivity: ${activityName}\nDate: ${formattedDateText}\nTime: ${formattedTimeText}\n\nThanks,`,
    )}`;
    const ctaUrl = isCancelled ? cancelledCtaUrl : directionsUrl;
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;

    let sentCount = 0;
    let failedCount = 0;
    let firstErrorReason = '';
    this.logger.log(
      'Starting activities-assignment mail send loop',
      this.context,
      {
        templateVariant,
        status,
        recipientCount: recipients.length,
        recipients: recipients.map((r) => r.email),
      },
    );

    for (const recipient of recipients) {
      const badgeImageHtml = `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
          <tr>
            <td style="padding:0;">
              <div style="background:${statusColor}; color:#ffffff; font-size:10px; font-weight:800; letter-spacing:0.8px; text-transform:uppercase; padding:7px 10px; border-bottom-left-radius:8px; text-align:center; min-width:96px;">
                ${status}
              </div>
            </td>
          </tr>
        </table>
      `;
      const badgeTextFallbackHtml = `
        <div style="position:absolute; right:10px; top:10px; background:${statusColor}; color:#fff; font-size:10px; letter-spacing:1px; font-weight:700; padding:6px 10px; border-radius:4px;">${status}</div>
      `;
      const activityImageHtml = activityImageUrl
        ? `<img src="${activityImageUrl}" alt="Activity image" style="width:150px; height:112px; object-fit:cover; border-radius:6px; border:1px solid #ececec;" />`
        : `<div style="width:150px; height:112px; border:1px solid #ececec; border-radius:6px; background:#f7f7f7; color:#8a8a8a; font-size:12px; display:flex; align-items:center; justify-content:center;">No image</div>`;
      const content = `
        <div style="font-family:'Segoe UI', Arial, sans-serif; color:#232323; max-width:640px; margin:0 auto;">
          <p style="font-size:17px; color:#b0b0b0; margin:0 0 8px 0; text-align:center;">Hello, ${recipient.guestName} -</p>
          <h2 style="margin:0; font-size:44px; line-height:1.06; color:#2d2d2d; font-weight:700; text-align:center;">${headingLine}</h2>
          <h2 style="margin:6px 0 12px 0; font-size:46px; color:${isCancelled ? '#ef4b5e' : '#f4a62a'}; font-style:italic; font-weight:800; text-align:center;">${headingStatus}</h2>
          <p style="margin:0 0 18px 0; color:#8a8a8a; font-size:14px; text-align:center;">${introLine}</p>

          <div style="border:1px solid #e3e3e3; border-radius:10px; padding:0; background:#fff; overflow:hidden;">
            <table style="width:100%; border-collapse:collapse;">
              <tr>
                <td style="padding:0;"></td>
                <td style="padding:0; width:108px;" align="right">${badgeImageHtml}</td>
              </tr>
            </table>
            <table style="width:100%; border-collapse:collapse;">
              <tr>
                <td style="width:166px; vertical-align:top; padding:8px 8px 8px 10px;">${activityImageHtml}</td>
                <td style="vertical-align:top; padding:8px 12px 8px 2px;">
                  <p style="margin:0; font-size:18px; line-height:1.1; font-weight:700; color:#2d2d2d;">${activityName}</p>
                  <table style="width:100%; border-collapse:collapse;">
                    <tr>
                      <td style="width:50%; padding:1px 6px 2px 0; vertical-align:top;">
                        <p style="margin:0; font-size:10px; text-transform:uppercase; color:#b8b8b8; font-weight:700; letter-spacing:0.4px;">Date</p>
                        <p style="margin:2px 0 0 0; font-size:11px; font-weight:800; color:#2d2d2d;">${formattedDateText}</p>
                      </td>
                      <td style="width:50%; padding:1px 0 2px 6px; vertical-align:top;">
                        <p style="margin:0; font-size:10px; text-transform:uppercase; color:#b8b8b8; font-weight:700; letter-spacing:0.4px;">Time</p>
                        <p style="margin:2px 0 0 0; font-size:11px; font-weight:800; color:#2d2d2d;">${formattedTimeText}</p>
                      </td>
                    </tr>
                    <tr>
                      <td style="width:50%; padding:4px 6px 0 0; vertical-align:top;">
                        <p style="margin:0; font-size:10px; text-transform:uppercase; color:#b8b8b8; font-weight:700; letter-spacing:0.4px;">Slots Scheduled</p>
                        <p style="margin:2px 0 0 0; font-size:11px; font-weight:800; color:#2d2d2d;">${slotsScheduledText}</p>
                      </td>
                      <td style="width:50%; padding:4px 0 0 6px; vertical-align:top;">
                        <p style="margin:0; font-size:10px; text-transform:uppercase; color:#b8b8b8; font-weight:700; letter-spacing:0.4px;">Location</p>
                        <p style="margin:2px 0 0 0; font-size:11px; font-weight:800; color:#2d2d2d;">${locationText}</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </div>

          <div style="margin-top:14px; padding:12px; background:#fbf6eb; border-left:3px solid #f4a62a;">
            <p style="margin:0 0 4px 0; font-size:18px; font-weight:700; color:#2d2d2d;">Note</p>
            <p style="margin:0; color:#666; font-size:13px;">${noteText}</p>
          </div>

          <div style="margin-top:20px; margin-bottom:30px; text-align:center;">
            <p style="margin:0 0 6px 0; font-size:36px; line-height:1.1; font-weight:700; color:#2d2d2d;">${ctaHeading}</p>
            <p style="margin:0 0 10px 0; color:#8a8a8a; font-size:14px;">${ctaSubText}</p>
            <a href="${ctaUrl}" style="display:inline-block; background:#f4a62a; color:#fff; text-decoration:none; font-size:12px; font-weight:700; text-transform:uppercase; padding:11px 22px;">${ctaButtonText}</a>
          </div>
        </div>
      `;
      const payload = {
        to: [recipient.email],
        type: 'EMAIL',
        subject: mailSubject,
        content,
        keywords: {
          guestName: recipient.guestName,
        },
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.CLIENT,
      };

      try {
        this.logger.log(
          'Sending activities-assignment mail to recipient',
          this.context,
          {
            templateVariant,
            status,
            email: recipient.email,
          },
        );
        // eslint-disable-next-line no-await-in-loop
        const response = await axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          payload,
          {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          },
        );
        sentCount += 1;
        this.logger.log(
          'Activities-assignment guest scheduled mail sent',
          this.context,
          {
            templateVariant,
            status,
            email: recipient.email,
            responseStatus: response.status,
          },
        );
      } catch (error) {
        failedCount += 1;
        const reason =
          error instanceof Error ? error.message : 'Unknown notification error';
        if (!firstErrorReason) firstErrorReason = reason;
        this.logger.error(
          'Failed to send activities-assignment guest scheduled mail',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            templateVariant,
            status,
            email: recipient.email,
            reason,
          },
        );
      }
    }

    if (sentCount > 0 && failedCount === 0) {
      const result = {
        status: 'sent' as const,
        email: recipients[0]?.email,
        totalRecipients: recipients.length,
        sentCount,
        failedCount,
      };
      this.logger.log(
        'Completed activities-assignment mail dispatch',
        this.context,
        {
          templateVariant,
          ...result,
        },
      );
      return result;
    }

    if (sentCount > 0 && failedCount > 0) {
      const result = {
        status: 'failed' as const,
        reason: `partial failure: ${failedCount} failed, ${sentCount} sent`,
        email: recipients[0]?.email,
        totalRecipients: recipients.length,
        sentCount,
        failedCount,
      };
      this.logger.warn(
        'Completed activities-assignment mail dispatch with partial failure',
        this.context,
        {
          templateVariant,
          ...result,
        },
      );
      return result;
    }

    const result = {
      status: 'failed' as const,
      reason: firstErrorReason || 'All notification attempts failed',
      email: recipients[0]?.email,
      totalRecipients: recipients.length,
      sentCount,
      failedCount,
    };
    this.logger.error(
      'Completed activities-assignment mail dispatch with failure',
      result.reason,
      this.context,
      {
        templateVariant,
        ...result,
      },
    );
    return result;
  }

  private extractBookingGuestIds(
    dto: Record<string, any>,
    createdData: Record<string, any>,
  ): string[] {
    const fromDtoItems = Array.isArray(dto?.items)
      ? dto.items
          .map((i: any) => String(i?.guestId ?? '').trim())
          .filter(Boolean)
      : [];
    const fromCreatedItems = Array.isArray(createdData?.items)
      ? createdData.items
          .map((i: any) => String(i?.guestId ?? i?.bookingGuestId ?? '').trim())
          .filter(Boolean)
      : [];
    const oneFromCreated = String(
      createdData?.guestId ?? createdData?.bookingGuestId ?? '',
    ).trim();
    const all = [
      ...fromDtoItems,
      ...fromCreatedItems,
      ...(oneFromCreated ? [oneFromCreated] : []),
    ];
    return [...new Set(all)];
  }

  private flattenObjects(objects: Record<string, any>[]): Record<string, any> {
    const out: Record<string, any> = {};
    const walk = (prefix: string, value: any) => {
      if (value == null) return;
      if (Array.isArray(value)) {
        if (value.length > 0) walk(prefix, value[0]);
        return;
      }
      if (typeof value === 'object') {
        Object.entries(value).forEach(([k, v]) => {
          const next = prefix ? `${prefix}.${k}` : k;
          out[next] = v;
          walk(next, v);
        });
        return;
      }
      out[prefix] = value;
    };
    objects.forEach((obj) => walk('', obj));
    return out;
  }

  private pickFirstString(
    source: Record<string, any>,
    keys: string[],
  ): string | null {
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  }

  private formatDateForMail(rawDate: string): string {
    if (!rawDate || rawDate === 'N/A') return 'N/A';
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return rawDate;
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  }

  private formatTimeForMail(rawTime: string): string {
    const val = String(rawTime || '').trim();
    if (!val) return '';
    if (/AM|PM/i.test(val)) return val.toUpperCase();
    const m = val.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!m) return val;
    const hh = Number(m[1]);
    const mm = m[2];
    const h12 = hh % 12 || 12;
    const ap = hh >= 12 ? 'PM' : 'AM';
    return `${h12}:${mm} ${ap}`;
  }

  private formatTimeRangeForMail(rawRange: string): string {
    if (!rawRange || rawRange === 'N/A') return 'N/A';
    const value = String(rawRange);
    if (value.includes('-')) {
      const [s, e] = value.split('-').map((t) => t.trim());
      return `${this.formatTimeForMail(s)} - ${this.formatTimeForMail(e)}`;
    }
    return this.formatTimeForMail(value);
  }

  private async resolveFallbackImageUrl(
    flattened: Record<string, any>,
  ): Promise<string> {
    try {
      const repo = this.activityAssignmentRepo as any;

      // 1) Unit image first from catalog unit repo
      const unitId =
        this.pickFirstString(flattened, ['unitId', 'unit.unitId']) || '';
      if (unitId && repo?.catalogProductUnitRepo?.findOne) {
        const unit = await repo.catalogProductUnitRepo.findOne({
          where: { unitId: Number(unitId) as any },
        });
        const unitImage = Array.isArray(unit?.images)
          ? String(unit.images[0] || '')
          : '';
        if (unitImage) return unitImage;
      }

      // 2) Product image fallback from catalog product repo
      const productId =
        this.pickFirstString(flattened, ['productId', 'product.productId']) ||
        '';
      if (productId && repo?.catalogProductMasterRepo?.findOne) {
        const product = await repo.catalogProductMasterRepo.findOne({
          where: { productId: Number(productId) as any },
        });
        const productImage =
          getPrimaryImageUrl(resolveProductCatalogImages(product ?? {})) ?? '';
        if (productImage) return productImage;
      }

      // 3) Last fallback from assignment context (if assignment id exists)
      const assignmentId =
        this.pickFirstString(flattened, [
          'activityAssignmentId',
          'assignmentId',
        ]) || '';
      if (assignmentId) {
        const context = await this.getAssignmentMailContext(assignmentId);
        if (context?.activityImageUrl) {
          return String(context.activityImageUrl);
        }
      }
    } catch (error) {
      this.logger.warn(
        'Failed resolving fallback image for mail card',
        this.context,
        {
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }
    return '';
  }

  private async enrichDateTimeFromSlot(
    activitySlotId: string,
    currentDateText: string,
  ): Promise<{ dateText: string; timeText: string }> {
    try {
      const repo = this.activityAssignmentRepo as any;
      const slotsRepo = repo?.activitySlotsRepo;
      if (!slotsRepo || typeof slotsRepo.findOne !== 'function') {
        return { dateText: currentDateText || 'N/A', timeText: 'N/A' };
      }
      const slot = await slotsRepo.findOne({
        where: { activitySlotId },
      });
      if (!slot) return { dateText: currentDateText || 'N/A', timeText: 'N/A' };
      const dateText = slot.slotDate
        ? new Date(slot.slotDate).toISOString().split('T')[0]
        : currentDateText || 'N/A';
      const start = String(slot.slotStartTime || '').trim();
      const end = String(slot.slotEndTime || '').trim();
      const timeText =
        start && end ? `${start} - ${end}` : start || end || 'N/A';
      return { dateText, timeText };
    } catch {
      return { dateText: currentDateText || 'N/A', timeText: 'N/A' };
    }
  }

  async updateActivityAssignment(
    assignmentId: string,
    dto: UpdateActivityAssignmentDto,
  ) {
    this.logger.log(
      'Attempting to update activity assignment data...',
      this.context,
      dto,
    );

    const data = await this.activityAssignmentRepo.updateActivityAssignment(
      assignmentId,
      dto,
    );
    const updateMailContext = await this.prepareUpdateMailPayload(
      assignmentId,
      dto as any,
      data as any,
    );

    const normalizedStatus = String(
      (dto as any)?.activityStatus || '',
    ).toUpperCase();
    const normalizedAction = String((dto as any)?.action || '').toUpperCase();
    const normalizedComment = String(dto.comment || '').toUpperCase();
    const isCancelledUpdate =
      normalizedStatus === 'CANCELLED' ||
      normalizedAction === 'CANCELLED' ||
      normalizedAction === 'CANCEL' ||
      normalizedComment.includes('CANCEL');

    const mailStatus = await this.sendGuestActivityScheduledMail(
      updateMailContext,
      updateMailContext,
      isCancelledUpdate ? 'cancelled' : 'scheduled',
      'update',
    );

    this.logger.log('Updated activity assignment data', this.context, {
      assignmentId,
      mailStatus,
    });

    return {
      success: true,
      message: 'Updated activity assignment data',
      data: data,
      mailStatus,
    };
  }

  private async prepareUpdateMailPayload(
    assignmentId: string,
    dto: Record<string, any>,
    updatedData: Record<string, any>,
  ): Promise<Record<string, any>> {
    const base: Record<string, any> = {
      ...(updatedData || {}),
      ...(dto || {}),
      assignmentId,
    };
    const context = await this.getAssignmentMailContext(assignmentId);
    if (!context) return base;
    return {
      ...context,
      ...base,
      // Keep context values when DTO omits these fields
      guestId: base.guestId || context.guestId,
      guestEmail: base.guestEmail || context.guestEmail,
      guestName: base.guestName || context.guestName,
      activityImageUrl: base.activityImageUrl || context.activityImageUrl,
      activityName: base.activityName || context.activityName,
      productName: base.productName || context.productName,
      timeRange: base.timeRange || context.timeRange,
      activityDate: base.activityDate || context.activityDate,
      activitySlotId: base.activitySlotId || context.activitySlotId,
      bookingId: base.bookingId || context.bookingId,
    };
  }

  private async getAssignmentMailContext(
    assignmentId: string,
  ): Promise<Record<string, any> | null> {
    const payload = await this.prepareDeleteMailPayload(assignmentId);
    if (!payload || !payload.activityAssignmentId) {
      return null;
    }
    return payload;
  }

  async deleteActivityAssignment(assignmentId: string, bookingId?: string) {
    this.logger.log(
      'Attempting to delete activity assignment...',
      this.context,
      { assignmentId, bookingId },
    );

    const deletedActivityAssignment =
      await this.activityAssignmentRepo.deleteActivityAssignment(
        assignmentId,
        bookingId,
      );

    this.sendGuestActivityDeleteMail(deletedActivityAssignment);

    this.logger.log('Deleted activity assignment', this.context, {
      assignmentId,
    });

    return {
      success: true,
      message: 'Activity assignment removed successfully',
    };
  }

  private async sendGuestActivityDeleteMail(dto: ActivityAssignment) {
    let payload: Record<string, any> = {
      action: 'CANCELLED',
      bookingId: dto.bookingId,
    };

    try {
      const guest = await this.bookingGuestsRepo.findById(dto.guestId);
      const activity = await this.activitiesRepo.getActivityById(
        dto.activityId,
      );
      const slot = activity.slots?.find(
        (slot) => String(slot.activitySlotId) === String(dto.activitySlotId),
      );
      const units = activity.product?.units || [];
      const activityProduct = activity.product || undefined;
      const activityUnit = units.length > 0 ? units[0] : undefined;

      const guestName =
        [guest?.firstName, guest?.lastName].filter(Boolean).join(' ').trim() ||
        'Guest';
      const slotStart = slot?.slotStartTime || '';
      const slotEnd = slot?.slotEndTime || '';
      const timeRange =
        slotStart && slotEnd
          ? `${slotStart} - ${slotEnd}`
          : slotStart || slotEnd || '';

      const unitImageUrl = Array.isArray(activityUnit?.images)
        ? String(activityUnit.images[0] || '')
        : '';
      const productImageUrl =
        getPrimaryImageUrl(
          resolveProductCatalogImages(activityProduct ?? {}),
        ) ?? '';

      const imageUrl = unitImageUrl || productImageUrl;

      payload = {
        ...payload,
        activityAssignmentId: dto.activityAssignmentId,
        guestId: dto.guestId,
        bookingId: dto.bookingId,
        activityId: dto.activityId,
        activityDate: dto.activityDate,
        activitySlotId: dto.activitySlotId,
        productId: dto.productId,
        unitId: dto.unitId,
        comment: dto.comment,
        guestEmail: guest?.email || '',
        guestName,
        firstName: guest?.firstName || '',
        activityName: activityProduct?.name || 'Activity Slot',
        productName: activityProduct?.name || 'Activity Slot',
        unitImage: unitImageUrl,
        unitImageUrl,
        productImage: productImageUrl,
        timeRange,
        activityImageUrl: imageUrl,
      };

      if (!payload.guestEmail && payload.guestId) {
        try {
          const bookingGuest = await this.bookingGuestsRepo.findById(
            String(payload.guestId),
          );
          if (bookingGuest?.email) {
            payload.guestEmail = bookingGuest.email;
          }
          if (!payload.guestName) {
            payload.guestName =
              [bookingGuest?.firstName, bookingGuest?.lastName]
                .filter(Boolean)
                .join(' ')
                .trim() || 'Guest';
          }
        } catch (error) {
          this.logger.warn(
            'Failed to enrich delete mail payload from booking guest repository',
            this.context,
            {
              dto,
              guestId: payload.guestId,
              error: error instanceof Error ? error.message : String(error),
            },
          );
        }
      }
    } catch (error) {
      this.logger.warn('Failed to prepare delete mail payload', this.context, {
        dto,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // async send guest delete activity mail in background
    this.sendGuestActivityScheduledMail(
      payload as any,
      payload as any,
      'cancelled',
      'delete',
    );
  }

  private async prepareDeleteMailPayload(
    assignmentId: string,
    bookingId?: string,
  ): Promise<Record<string, any>> {
    const base: Record<string, any> = {
      action: 'CANCELLED',
      assignmentId,
      bookingId,
    };
    try {
      const repo = this.activityAssignmentRepo as any;
      const rawAssignmentRepo = repo?.activityAssignmentRepo;
      if (
        !rawAssignmentRepo ||
        typeof rawAssignmentRepo.createQueryBuilder !== 'function'
      ) {
        this.logger.warn(
          'Unable to resolve assignment repository for delete mail payload',
          this.context,
          { assignmentId },
        );
        return base;
      }
      const row = await rawAssignmentRepo
        .createQueryBuilder('aa')
        .leftJoinAndSelect('aa.guest', 'guest')
        .leftJoinAndSelect('aa.product', 'product')
        .leftJoinAndSelect('aa.unit', 'unit')
        .leftJoinAndSelect('aa.slot', 'slot')
        .where('aa.activityAssignmentId = :assignmentId', { assignmentId })
        .getOne();
      if (!row) {
        this.logger.warn(
          'Assignment not found while preparing delete mail payload',
          this.context,
          { assignmentId },
        );
        return base;
      }

      const guestName =
        [row.guest?.firstName, row.guest?.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() || 'Guest';
      const slotStart = row.slot?.slotStartTime || '';
      const slotEnd = row.slot?.slotEndTime || '';
      const timeRange =
        slotStart && slotEnd
          ? `${slotStart} - ${slotEnd}`
          : slotStart || slotEnd || '';
      const unitImageUrl = Array.isArray(row.unit?.images)
        ? String(row.unit.images[0] || '')
        : '';
      const productImageUrl =
        getPrimaryImageUrl(resolveProductCatalogImages(row.product ?? {})) ??
        '';
      const imageUrl = unitImageUrl || productImageUrl;

      const payload: Record<string, any> = {
        ...base,
        activityAssignmentId: row.activityAssignmentId,
        guestId: row.guestId,
        bookingId: row.bookingId,
        activityId: row.activityId,
        activityDate: row.activityDate,
        activitySlotId: row.activitySlotId,
        productId: row.productId,
        unitId: row.unitId,
        comment: row.comment,
        guestEmail: row.guest?.email || '',
        guestName,
        firstName: row.guest?.firstName || '',
        activityName: row.product?.name || 'Activity Slot',
        productName: row.product?.name || 'Activity Slot',
        unitImage: unitImageUrl,
        unitImageUrl,
        productImage: productImageUrl,
        timeRange,
        activityImageUrl: imageUrl,
      };

      if (!payload.guestEmail && payload.guestId) {
        try {
          const bookingGuest = await this.bookingGuestsRepo.findById(
            String(payload.guestId),
          );
          if (bookingGuest?.email) {
            payload.guestEmail = bookingGuest.email;
          }
          if (!payload.guestName) {
            payload.guestName =
              [bookingGuest?.firstName, bookingGuest?.lastName]
                .filter(Boolean)
                .join(' ')
                .trim() || 'Guest';
          }
        } catch (error) {
          this.logger.warn(
            'Failed to enrich delete mail payload from booking guest repository',
            this.context,
            {
              assignmentId,
              guestId: payload.guestId,
              error: error instanceof Error ? error.message : String(error),
            },
          );
        }
      }

      return payload;
    } catch (error) {
      this.logger.warn('Failed to prepare delete mail payload', this.context, {
        assignmentId,
        error: error instanceof Error ? error.message : String(error),
      });
      return base;
    }
  }
}
