import { Controller, Get, Query } from '@nestjs/common';
import { ActivitiesScheduleMasterService } from './activities-schedule-master.service';
import { FindActivityScheduleMasterDto } from '@aoap/aoap-data-layer';

@Controller('master/activities-schedules')
export class ActivitiesScheduleMasterController {
  constructor(
    private readonly activityScheduleService: ActivitiesScheduleMasterService,
  ) {}

  @Get('')
  async getActivityScheduleMasterData(
    @Query() dto: FindActivityScheduleMasterDto,
  ) {
    return this.activityScheduleService.getScheduleMasterData(dto);
  }
}
