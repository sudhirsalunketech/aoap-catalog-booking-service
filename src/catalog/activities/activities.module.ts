import { S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { CatalogActivitiesRepo } from './catalog-activities.repo';

@Module({
  imports: [S3Module],
  controllers: [ActivitiesController],
  providers: [ActivitiesService, CatalogActivitiesRepo],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
