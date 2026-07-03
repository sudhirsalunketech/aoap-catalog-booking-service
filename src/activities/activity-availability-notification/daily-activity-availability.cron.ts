import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ActivityAvailabilityNotificationService } from './activity-availability-notification.service';

const DEFAULT_CRON_TIMEZONE = 'America/Chicago';

/**
 * Checks every 15 minutes (park timezone). Sends one Slack report per property per day
 * during the window [first activity slot − lead hours, first activity slot).
 * Each report includes today + tomorrow availability.
 */
@Injectable()
export class DailyActivityAvailabilityCron {
  private readonly logger = new Logger(DailyActivityAvailabilityCron.name);

  constructor(
    private readonly activityAvailabilityNotificationService: ActivityAvailabilityNotificationService,
  ) {}

  @Cron('*/15 * * * *', {
    name: 'daily-activity-availability',
    timeZone:
      process.env.ACTIVITY_AVAILABILITY_CRON_TIMEZONE || DEFAULT_CRON_TIMEZONE,
  })
  async handleDailyActivityAvailability(): Promise<void> {
    const startedAt = Date.now();

    try {
      await this.activityAvailabilityNotificationService.runScheduledCheck();
      this.logger.log('Activity availability schedule tick completed', {
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      this.logger.error(
        'Activity availability schedule tick failed',
        error instanceof Error ? error.stack : String(error),
        { durationMs: Date.now() - startedAt },
      );
    }
  }
}
