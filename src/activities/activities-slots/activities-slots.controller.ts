import { Body, Controller, Param, Post, Put } from '@nestjs/common';
import { ActivitiesSlotsService } from './activities-slots.service';
import {
  CreateActivitySlotsDto,
  UpdateActivitySlotsDto,
} from '@aoap/aoap-data-layer';

@Controller('master/activities/slots')
export class ActivitiesSlotsController {
  constructor(private readonly activitiesSlotsRepo: ActivitiesSlotsService) {}

  @Post('')
  async createSlot(@Body() dto: CreateActivitySlotsDto) {
    return this.activitiesSlotsRepo.createSlot(dto);
  }

  @Put(':slotId')
  async updateSlot(
    @Param('slotId') slotId: string,
    @Body() dto: UpdateActivitySlotsDto,
  ) {
    return this.activitiesSlotsRepo.updateSlot(slotId, dto);
  }
}
