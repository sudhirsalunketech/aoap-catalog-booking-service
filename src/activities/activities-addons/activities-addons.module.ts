import {
  ActivitiesModule as DataActivitiesModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ActivitiesAddonsController } from './activities-addons.controller';
import { ActivitiesAddonsService } from './activities-addons.service';

@Module({
  imports: [DataActivitiesModule],
  controllers: [ActivitiesAddonsController],
  providers: [ActivitiesAddonsService],
  exports: [ActivitiesAddonsService],
})
export class ActivitiesAddonsModule {}
