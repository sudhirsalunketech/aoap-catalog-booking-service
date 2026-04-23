import { Module } from '@nestjs/common';
import { ActivitiesModule as DataActivitiesModule } from '@aoap/aoap-data-layer';
import { ActivityStaffMappingController } from './activity-staff-mapping.controller';
import { ActivityStaffMappingService } from './activity-staff-mapping.service';

@Module({
  imports: [DataActivitiesModule],
  controllers: [ActivityStaffMappingController],
  providers: [ActivityStaffMappingService],
  exports: [ActivityStaffMappingService],
})
export class ActivityStaffMappingModule {}
