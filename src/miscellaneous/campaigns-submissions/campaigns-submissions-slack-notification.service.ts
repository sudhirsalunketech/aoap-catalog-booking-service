import { concernConfig } from '@/config/config';
import {
  CampaignsRepo,
  CampaignsSubmissionsRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class CampaignsSubmissionsSlackNotificationService {
  private readonly context = CampaignsSubmissionsSlackNotificationService.name;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly campaignsRepo: CampaignsRepo,
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  /**
   * Background Slack alert for campaign popup submissions (create/update).
   * Campaign name, promo code, and end date come from campaigns; received date
   * uses the latest of campaign_submissions.created_at / updated_at.
   */
  scheduleNotification(submission: {
    campaignSubmissionId: string;
    campaignId: string;
    email?: string | null;
    phoneNo?: string | null;
  }): void {
    this.sendToNotificationService(submission).catch((error) => {
      this.logger.error(
        'Campaign submission Slack notification failed',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          campaignId: submission.campaignId,
        },
      );
    });
  }

  private async sendToNotificationService(submission: {
    campaignSubmissionId: string;
    campaignId: string;
    email?: string | null;
    phoneNo?: string | null;
  }): Promise<void> {
    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification URL not configured; skipping campaign Slack notification',
        this.context,
        { campaignSubmissionId: submission.campaignSubmissionId },
      );
      return;
    }

    const [campaign, submissionRow] = await Promise.all([
      this.campaignsRepo.findOneCampaignById(submission.campaignId),
      this.campaignsSubmissionsRepo.findOneCampaignsSubmissions(
        submission.campaignSubmissionId,
      ),
    ]);

    if (!campaign) {
      this.logger.warn(
        'Campaign not found for Slack notification; skipping',
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          campaignId: submission.campaignId,
        },
      );
      return;
    }

    const payload = {
      campaignName: campaign.campaignName,
      email: submissionRow.email ?? submission.email ?? undefined,
      mobile: submissionRow.phoneNo ?? submission.phoneNo ?? undefined,
      promoCode: campaign.promoCode ?? undefined,
      campaignExpiresOn: this.toIsoString(campaign.endDate)!,
      createdAt: this.toIsoString(submissionRow.createdAt),
      updatedAt: this.toIsoString(submissionRow.updatedAt),
    };

    const response = await axios.post(
      `${this.notificationServiceUrl}/api/notification/slack/campaign-submission`,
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

    if (statusOk && bodySuccess) {
      this.logger.log(
        'Campaign submission Slack notification sent',
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          campaignId: submission.campaignId,
          campaignName: payload.campaignName,
          promoCode: payload.promoCode,
          createdAt: payload.createdAt,
          updatedAt: payload.updatedAt,
          skipped: response?.data?.skipped === true,
        },
      );
      return;
    }

    this.logger.warn(
      'Campaign submission Slack notification not successful',
      this.context,
      {
        campaignSubmissionId: submission.campaignSubmissionId,
        status: response?.status,
        message: response?.data?.message,
      },
    );
  }

  private toIsoString(value?: Date | string | null): string | undefined {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    return date.toISOString();
  }
}
