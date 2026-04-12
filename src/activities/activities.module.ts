import {
  S3Module,
  ActivitiesModule as DataActivitiesModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';

@Module({
  imports: [DataActivitiesModule, S3Module],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
