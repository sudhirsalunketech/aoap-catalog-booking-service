import { Module } from '@nestjs/common';
import { ActivitiesSlotsController } from './activities-slots.controller';
import { ActivitiesSlotsService } from './activities-slots.service';
import { ActivitiesModule as DataActivitiesModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [DataActivitiesModule],
  controllers: [ActivitiesSlotsController],
  providers: [ActivitiesSlotsService],
})
export class ActivitiesSlotsModule {}
