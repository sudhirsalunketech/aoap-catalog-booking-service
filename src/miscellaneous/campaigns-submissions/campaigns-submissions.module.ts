import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';

import { CampaignsSubmissionsController } from './campaigns-submissions.controller';
import { CampaignsSubmissionsGhlSyncService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-ghl-sync.service';
import { CampaignsSubmissionsEmailNotificationService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-email-notification.service';
import { CampaignsSubmissionsSlackNotificationService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-slack-notification.service';
import { CampaignsSubmissionsService } from './campaigns-submissions.service';

@Module({
  imports: [
    DataMiscellaneousModule,
    WinstonLoggingModule,
    FormNotificationConfigModule,
  ],
  controllers: [CampaignsSubmissionsController],
  providers: [
    CampaignsSubmissionsService,
    CampaignsSubmissionsGhlSyncService,
    CampaignsSubmissionsSlackNotificationService,
    CampaignsSubmissionsEmailNotificationService,
  ],
})
export class CampaignsSubmissionsModule {}
