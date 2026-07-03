import {
  S3Module,
  ActivitiesModule as DataActivitiesModule,
  ProductCatalogModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { ActivitiesAssignmentModule } from './activities-assignment/activities-assignment.module';
import { ActivityStaffMappingModule } from './activity-staff-mapping/activity-staff-mapping.module';
import { ActivitiesSlotsModule } from './activities-slots/activities-slots.module';
import { ActivityAvailabilityNotificationService } from './activity-availability-notification/activity-availability-notification.service';
import { DailyActivityAvailabilityCron } from './activity-availability-notification/daily-activity-availability.cron';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    DataActivitiesModule,
    ProductCatalogModule,
    S3Module,
    ActivitiesAssignmentModule,
    ActivityStaffMappingModule,
    ActivitiesSlotsModule,
  ],
  controllers: [ActivitiesController],
  providers: [
    ActivitiesService,
    ActivityAvailabilityNotificationService,
    DailyActivityAvailabilityCron,
  ],
  exports: [ActivitiesService, ActivityAvailabilityNotificationService],
})
export class ActivitiesModule {}
