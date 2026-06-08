import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule],
  controllers: [CampaignsController],
  providers: [CampaignsService],
})
export class CampaignsModule {}
