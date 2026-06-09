import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsSubmissionsController } from './campaigns-submissions.controller';
import { CampaignsSubmissionsService } from './campaigns-submissions.service';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule],
  controllers: [CampaignsSubmissionsController],
  providers: [CampaignsSubmissionsService],
})
export class CampaignsSubmissionsModule {}
