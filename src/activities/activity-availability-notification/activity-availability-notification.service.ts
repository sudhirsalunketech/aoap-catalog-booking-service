import { concernConfig } from '@/config/config';
import {
  ActivitiesRepo,
  ActivitySubCategoryEnum,
  CatalogPropertyMasterRepo,
  formatTime12Hour,
  PropertyMaster,
  StatusEnum,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  formatActivityAvailabilityActivitySection,
  formatActivityAvailabilityFullReport,
  formatActivityAvailabilitySlotLine,
} from './activity-availability-slack-formatter';
import {
  buildSentLedgerKey,
  formatYmd,
  getZonedClock,
  resolveLeadHours,
  shouldSendActivityAvailabilityNow,
} from './activity-availability-schedule.helper';

type DayReport = {
  dateLabel: string;
  totalBookings: number;
  activityDetails: string;
};

type ActivitySlotRow = {
  activitySlotId: string;
  slotStartTime: string;
  slotCapacity: number;
  isActive: boolean;
};

type ActivityWithSlots = {
  activityId: string;
  totalCapacity?: number | null;
  product?: { name?: string | null };
  slots?: ActivitySlotRow[];
};

const REPORT_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DEFAULT_CRON_TIMEZONE = 'America/Chicago';
const NO_SLOTS_MESSAGE = 'No activity slots scheduled.';

@Injectable()
export class ActivityAvailabilityNotificationService {
  private readonly context = ActivityAvailabilityNotificationService.name;
  private readonly notificationServiceUrl: string;
  /** propertyId:YYYY-MM-DD → prevents duplicate sends per park day (single instance). */
  private readonly sentLedger = new Map<string, string>();

  constructor(
    private readonly activitiesRepo: ActivitiesRepo,
    private readonly catalogPropertyMasterRepo: CatalogPropertyMasterRepo,
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  /**
   * Called every 15 minutes. Sends once per property per park day when local time is
   * inside [first active slot − lead hours, first active slot). Report includes today + tomorrow.
   */
  async runScheduledCheck(): Promise<void> {
    const startedAt = Date.now();
    const timezone = this.resolveCronTimezone();
    const leadHours = this.resolveLeadHours();
    const now = new Date();
    const todayYmd = formatYmd(getZonedClock(now, timezone));

    this.logger.log(
      'Activity availability schedule check started',
      this.context,
      {
        timezone,
        leadHours,
        todayYmd,
      },
    );

    const activityIdsByProperty = await this.loadActiveActivityIdsByProperty();
    const { data: properties = [] } =
      await this.catalogPropertyMasterRepo.findAllPropertyMaster({
        status: StatusEnum.ACTIVE,
      });

    const todayDate = this.getCalendarDateInTimezone(timezone, 0);
    let sentCount = 0;
    let skippedCount = 0;
    let failureCount = 0;

    for (const property of properties) {
      const propertyId = Number(property.propertyId);
      const ledgerKey = buildSentLedgerKey(propertyId, todayYmd);

      if (this.sentLedger.get(ledgerKey) === todayYmd) {
        skippedCount += 1;
        continue;
      }

      const activityIds = activityIdsByProperty.get(propertyId) ?? [];
      const earliestSlot =
        await this.activitiesRepo.findEarliestActiveSlotStartTime(
          activityIds,
          todayDate,
        );

      if (!earliestSlot) {
        this.logger.log(
          'Skipping property: no active activity slots today',
          this.context,
          { propertyId, propertyName: property.name, todayYmd },
        );
        skippedCount += 1;
        continue;
      }

      const due = shouldSendActivityAvailabilityNow({
        now,
        timezone,
        earliestSlotStartTime: earliestSlot,
        leadHours,
      });

      if (!due) {
        skippedCount += 1;
        continue;
      }

      try {
        await this.sendNotificationsForProperty(
          property,
          activityIds,
          timezone,
        );
        this.sentLedger.set(ledgerKey, todayYmd);
        sentCount += 1;
      } catch (error) {
        failureCount += 1;
        this.logger.error(
          'Activity availability notification failed for property',
          error instanceof Error ? error.stack : String(error),
          this.context,
          { propertyId, propertyName: property.name },
        );
      }
    }

    this.logger.log(
      'Activity availability schedule check completed',
      this.context,
      {
        propertyCount: properties.length,
        sentCount,
        skippedCount,
        failureCount,
        durationMs: Date.now() - startedAt,
        timezone,
        leadHours,
      },
    );
  }

  /** Force-send today + tomorrow report for all active properties (manual / ops). */
  async runDailyCheck(): Promise<void> {
    const startedAt = Date.now();
    const timezone = this.resolveCronTimezone();

    this.logger.log('Daily activity availability check started', this.context, {
      timezone,
      mode: 'force-all-properties',
    });

    const activityIdsByProperty = await this.loadActiveActivityIdsByProperty();
    const { data: properties = [] } =
      await this.catalogPropertyMasterRepo.findAllPropertyMaster({
        status: StatusEnum.ACTIVE,
      });

    let successCount = 0;
    let failureCount = 0;

    for (const property of properties) {
      const propertyId = Number(property.propertyId);
      const activityIds = activityIdsByProperty.get(propertyId) ?? [];

      try {
        await this.sendNotificationsForProperty(
          property,
          activityIds,
          timezone,
        );
        successCount += 1;
      } catch (error) {
        failureCount += 1;
        this.logger.error(
          'Activity availability notification failed for property',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            propertyId,
            propertyName: property.name,
            durationMs: Date.now() - startedAt,
          },
        );
      }
    }

    this.logger.log(
      'Daily activity availability check completed',
      this.context,
      {
        propertyCount: properties.length,
        successCount,
        failureCount,
        durationMs: Date.now() - startedAt,
        timezone,
      },
    );
  }

  private async sendNotificationsForProperty(
    property: PropertyMaster,
    activityIds: string[],
    timezone: string,
  ): Promise<void> {
    const propertyStartedAt = Date.now();
    const propertyId = Number(property.propertyId);
    const todayDate = this.getCalendarDateInTimezone(timezone, 0);
    const tomorrowDate = this.getCalendarDateInTimezone(timezone, 1);

    this.logger.log(
      'Processing activity availability for property',
      this.context,
      { propertyId, propertyName: property.name },
    );

    const [todayReport, tomorrowReport] = await Promise.all([
      this.generateDayReport(activityIds, todayDate),
      this.generateDayReport(activityIds, tomorrowDate),
    ]);

    await this.sendToNotificationService(property, todayReport, tomorrowReport);

    this.logger.log(
      'Activity availability Slack notification sent',
      this.context,
      {
        propertyId,
        propertyName: property.name,
        todayTotalBookings: todayReport.totalBookings,
        tomorrowTotalBookings: tomorrowReport.totalBookings,
        durationMs: Date.now() - propertyStartedAt,
      },
    );
  }

  private resolveLeadHours(): number {
    return resolveLeadHours(
      this.configService.get<string>('ACTIVITY_AVAILABILITY_LEAD_HOURS'),
    );
  }

  private resolveCronTimezone(): string {
    const configured = String(
      this.configService.get<string>('ACTIVITY_AVAILABILITY_CRON_TIMEZONE') ||
        '',
    ).trim();
    return configured.length > 0 ? configured : DEFAULT_CRON_TIMEZONE;
  }

  private getCalendarDateInTimezone(timezone: string, dayOffset: number): Date {
    const target = new Date(Date.now() + dayOffset * 86_400_000);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(target);

    const year = Number(parts.find((part) => part.type === 'year')?.value);
    const month = Number(parts.find((part) => part.type === 'month')?.value);
    const day = Number(parts.find((part) => part.type === 'day')?.value);

    const date = new Date(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  private formatReportDate(date: Date): string {
    const day = String(date.getDate()).padStart(2, '0');
    const month = REPORT_MONTHS_SHORT[date.getMonth()];
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  }

  private async loadActiveActivityIdsByProperty(): Promise<
    Map<number, string[]>
  > {
    const { data: activities = [] } =
      await this.activitiesRepo.getAllActivities({
        status: StatusEnum.ACTIVE,
        activitySubCategory: ActivitySubCategoryEnum.ACTIVITY,
      });

    const activityIdsByProperty = new Map<number, string[]>();

    for (const activity of activities) {
      if (!activity?.isActive || !activity?.product?.isActive) {
        continue;
      }

      const propertyId = Number(activity.product?.propertyId);
      if (!Number.isFinite(propertyId) || propertyId <= 0) {
        continue;
      }

      const existing = activityIdsByProperty.get(propertyId) ?? [];
      existing.push(String(activity.activityId));
      activityIdsByProperty.set(propertyId, existing);
    }

    return activityIdsByProperty;
  }

  private async generateDayReport(
    activityIds: string[],
    date: Date,
  ): Promise<DayReport> {
    if (activityIds.length === 0) {
      return {
        dateLabel: this.formatReportDate(date),
        totalBookings: 0,
        activityDetails: NO_SLOTS_MESSAGE,
      };
    }

    const slotData = await this.activitiesRepo.getActivitySlotsData({
      date,
      activitiesIds: activityIds,
    });

    const activities = (slotData.activities ?? []) as ActivityWithSlots[];
    const bookedCounts = slotData.bookedCounts ?? {};

    let totalBookings = 0;
    const activityLines: string[] = [];

    const sortedActivities = [...activities].sort((left, right) =>
      String(left.product?.name ?? '').localeCompare(
        String(right.product?.name ?? ''),
      ),
    );

    for (const activity of sortedActivities) {
      const slots = (activity.slots ?? [])
        .filter((slot) => slot.isActive)
        .sort((left, right) =>
          String(left.slotStartTime).localeCompare(String(right.slotStartTime)),
        );

      if (slots.length === 0) {
        continue;
      }

      const slotLines: string[] = [];

      for (const slot of slots) {
        const booked = Number(
          bookedCounts[slot.activitySlotId]?.bookedCount ?? 0,
        );
        totalBookings += booked;

        const slotCapacityNum = Number(slot.slotCapacity);
        const totalCapacity = Number(activity.totalCapacity || 0);
        const isUnlimited = slotCapacityNum === -1;
        const capacity = isUnlimited
          ? -1
          : slotCapacityNum > 0
            ? slotCapacityNum
            : totalCapacity;

        const time =
          formatTime12Hour(String(slot.slotStartTime)) ||
          String(slot.slotStartTime);

        slotLines.push(
          formatActivityAvailabilitySlotLine(time, booked, capacity),
        );
      }

      if (slotLines.length > 0) {
        activityLines.push(
          formatActivityAvailabilityActivitySection(
            activity.product?.name || 'Activity',
            slotLines,
          ),
        );
      }
    }

    return {
      dateLabel: this.formatReportDate(date),
      totalBookings,
      activityDetails:
        activityLines.length > 0
          ? activityLines.join('\n\n')
          : NO_SLOTS_MESSAGE,
    };
  }

  private async sendToNotificationService(
    property: PropertyMaster,
    todayReport: DayReport,
    tomorrowReport: DayReport,
  ): Promise<void> {
    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification URL not configured; skipping activity availability Slack notification',
        this.context,
        {
          propertyId: property.propertyId,
          propertyName: property.name,
        },
      );
      return;
    }

    const payload = {
      property_name: property.name,
      today_date: todayReport.dateLabel,
      today_total_bookings: todayReport.totalBookings,
      today_activity_details: todayReport.activityDetails,
      tomorrow_date: tomorrowReport.dateLabel,
      tomorrow_total_bookings: tomorrowReport.totalBookings,
      tomorrow_activity_details: tomorrowReport.activityDetails,
      report_message: formatActivityAvailabilityFullReport({
        propertyName: property.name,
        todayDate: todayReport.dateLabel,
        todayTotalBookings: todayReport.totalBookings,
        todayActivityDetails: todayReport.activityDetails,
        tomorrowDate: tomorrowReport.dateLabel,
        tomorrowTotalBookings: tomorrowReport.totalBookings,
        tomorrowActivityDetails: tomorrowReport.activityDetails,
      }),
    };

    const response = await axios.post(
      `${this.notificationServiceUrl}/api/notification/slack/activity-availability`,
      payload,
      {
        timeout: 10000,
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-key':
            this.configService.get<string>('INTERNAL_SERVICE_API_KEY') ||
            'aoap-dev-internal-key',
        },
      },
    );

    const statusOk = response?.status >= 200 && response?.status < 300;
    const bodySuccess = response?.data?.success !== false;

    if (!statusOk || !bodySuccess) {
      throw new Error(
        `Notification service returned status ${response?.status}: ${response?.data?.message ?? 'unknown error'}`,
      );
    }
  }
}
