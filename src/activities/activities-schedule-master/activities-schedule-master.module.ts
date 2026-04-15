import { Module } from '@nestjs/common';
import { ActivitiesScheduleMasterController } from './activities-schedule-master.controller';
import { ActivitiesScheduleMasterService } from './activities-schedule-master.service';
import { ActivitiesModule as DataActivitiesModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [DataActivitiesModule],
  controllers: [ActivitiesScheduleMasterController],
  providers: [ActivitiesScheduleMasterService],
  exports: [ActivitiesScheduleMasterService],
})
export class ActivitiesScheduleMasterModule {}
