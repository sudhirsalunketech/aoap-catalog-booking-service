import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ActivitiesSlotsService } from './activities-slots.service';
import {
  CreateActivitySlotsDto,
  UpdateActivitySlotsDto,
} from '@aoap/aoap-data-layer';

@Controller('master/activities/slots')
export class ActivitiesSlotsController {
  constructor(private readonly activitiesSlotsRepo: ActivitiesSlotsService) {}

  @Get(':slotId')
  async getSlotById(@Param('slotId') slotId: string) {
    return this.activitiesSlotsRepo.getSlotById(slotId);
  }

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

  @Delete(':slotId')
  async deleteSlot(@Param('slotId') slotId: string) {
    return this.activitiesSlotsRepo.deleteSlot(slotId);
  }
}
