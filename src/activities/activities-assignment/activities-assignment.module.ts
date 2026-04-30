import { Module } from '@nestjs/common';
import {
  BookingsModule,
  ActivitiesModule as DataActivitiesModule,
} from '@aoap/aoap-data-layer';
import { ActivitiesAssignmentController } from './activities-assignment.controller';
import { ActivitiesAssignmentService } from './activities-assignment.service';

@Module({
  imports: [DataActivitiesModule, BookingsModule],
  controllers: [ActivitiesAssignmentController],
  providers: [ActivitiesAssignmentService],
  exports: [ActivitiesAssignmentService],
})
export class ActivitiesAssignmentModule {}
