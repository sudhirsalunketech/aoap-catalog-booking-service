import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsSubmissionsController } from './campaigns-submissions.controller';
import { CampaignsSubmissionsGhlSyncService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-ghl-sync.service';
import { CampaignsSubmissionsSlackNotificationService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-slack-notification.service';
import { CampaignsSubmissionsService } from './campaigns-submissions.service';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule],
  controllers: [CampaignsSubmissionsController],
  providers: [
    CampaignsSubmissionsService,
    CampaignsSubmissionsGhlSyncService,
    CampaignsSubmissionsSlackNotificationService,
  ],
})
export class CampaignsSubmissionsModule {}
