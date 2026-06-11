import { concernConfig } from '@/config/config';
import { CampaignsRepo, WinstonLogger } from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

const GHL_SOURCE = 'Homepage Popup';

@Injectable()
export class CampaignsSubmissionsGhlSyncService {
  private readonly context = CampaignsSubmissionsGhlSyncService.name;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly campaignsRepo: CampaignsRepo,
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
  ) {
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      concernConfig.connectorServiceUrl;
  }

  /**
   * Background sync for miscellaneous.campaign_submissions → dedicated campaign GHL endpoint.
   * Does not use /api/sync/ghl/guest (auth guest flow).
   */
  scheduleSync(
    submission: {
      campaignSubmissionId: string;
      campaignId: string;
      email: string;
      phoneNo?: string | null;
      smsConsent?: boolean;
    },
    syncType: 'email' | 'phone',
  ): void {
    this.syncToConnector(submission, syncType).catch((error) => {
      this.logger.error(
        `Campaign submission ${syncType} GHL sync failed`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          email: submission.email,
        },
      );
    });
  }

  private async syncToConnector(
    submission: {
      campaignSubmissionId: string;
      campaignId: string;
      email: string;
      phoneNo?: string | null;
      smsConsent?: boolean;
    },
    syncType: 'email' | 'phone',
  ): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector URL not configured; skipping campaign GHL sync',
        this.context,
        { campaignSubmissionId: submission.campaignSubmissionId },
      );
      return;
    }

    if (!submission.email) {
      this.logger.warn(
        'Campaign submission missing email; skipping GHL sync',
        this.context,
        { campaignSubmissionId: submission.campaignSubmissionId },
      );
      return;
    }

    const campaign = await this.campaignsRepo.findOneCampaignById(
      submission.campaignId,
    );
    if (!campaign) {
      this.logger.warn(
        'Campaign not found for GHL sync; skipping',
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          campaignId: submission.campaignId,
        },
      );
      return;
    }

    const url = `${this.connectorServiceUrl}/api/sync/ghl/campaign-submission`;
    const payload: Record<string, unknown> = {
      campaignSubmissionId: String(submission.campaignSubmissionId),
      email: submission.email,
      campaignName: campaign.campaignName,
      promoCode: campaign.promoCode ?? '',
      source: GHL_SOURCE,
      syncType,
    };

    if (submission.phoneNo) payload.phoneNo = submission.phoneNo;
    if (submission.smsConsent != null)
      payload.smsConsent = submission.smsConsent;

    const response = await axios.post(url, payload, {
      timeout: 15000,
      headers: { 'Content-Type': 'application/json' },
    });

    const statusOk = response?.status >= 200 && response?.status < 300;
    const bodySuccess = response?.data?.success === true;

    if (statusOk && bodySuccess) {
      this.logger.log(
        `Campaign submission ${syncType} synced to GHL`,
        this.context,
        {
          campaignSubmissionId: submission.campaignSubmissionId,
          ghlContactId: response?.data?.ghlContactId,
        },
      );
    } else {
      this.logger.warn('Campaign GHL sync not successful', this.context, {
        campaignSubmissionId: submission.campaignSubmissionId,
        syncType,
        status: response?.status,
        message: response?.data?.message,
      });
    }
  }
}
