import { Module } from '@nestjs/common';
import {
  MiscellaneousModule as DataMiscellaneousModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';

import { CampaignsStepsService } from './campaigns-steps.service';
import { CampaignsStepsController } from './campaigns-steps.controller';

@Module({
  imports: [DataMiscellaneousModule, WinstonLoggingModule],
  providers: [CampaignsStepsService],
  controllers: [CampaignsStepsController],
})
export class CampaignsStepsModule {}
