import { Controller, Get, Query } from '@nestjs/common';
import { ActivitiesScheduleMasterService } from './activities-schedule-master.service';
import {
  FindActivityScheduleMasterDataDto,
  FindActivityScheduleMasterDto,
} from '@aoap/aoap-data-layer';

@Controller('master/activities-schedules')
export class ActivitiesScheduleMasterController {
  constructor(
    private readonly activityScheduleService: ActivitiesScheduleMasterService,
  ) {}

  @Get('booking')
  async getBookingActivityScheduleData(
    @Query() dto: FindActivityScheduleMasterDto,
  ) {
    return this.activityScheduleService.getBookingActivityScheduleData(dto);
  }

  @Get('slots-details')
  async getActivityScheduleData(
    @Query() dto: FindActivityScheduleMasterDataDto,
  ) {
    return this.activityScheduleService.getActivityScheduleMasterData(dto);
  }
}
