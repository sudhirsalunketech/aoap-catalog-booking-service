import {
  S3Module,
  ActivitiesModule as DataActivitiesModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { ActivitiesAssignmentModule } from './activities-assignment/activities-assignment.module';
import { ActivityStaffMappingModule } from './activity-staff-mapping/activity-staff-mapping.module';
import { ActivitiesSlotsModule } from './activities-slots/activities-slots.module';
import { ActivitiesAddonsModule } from './activities-addons/activities-addons.module';

@Module({
  imports: [
    DataActivitiesModule,
    S3Module,
    ActivitiesAssignmentModule,
    ActivityStaffMappingModule,
    ActivitiesSlotsModule,
    ActivitiesAddonsModule,
  ],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
