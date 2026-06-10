import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  S3Module,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule, S3Module],
  controllers: [CampaignsController],
  providers: [CampaignsService],
})
export class CampaignsModule {}
