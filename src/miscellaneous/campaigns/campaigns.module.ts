import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { CampaignsCookieGuard } from './campaigns.guard';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule],
  controllers: [CampaignsController],
  providers: [CampaignsService, CampaignsCookieGuard],
})
export class CampaignsModule {}
