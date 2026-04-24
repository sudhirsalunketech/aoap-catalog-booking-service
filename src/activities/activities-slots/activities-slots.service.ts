import {
  ActivitySlotsRepo,
  CreateActivitySlotsDto,
  UpdateActivitySlotsDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivitiesSlotsService {
  constructor(private readonly activitiesSlotRepo: ActivitySlotsRepo) {}

  async createSlot(dto: CreateActivitySlotsDto) {
    const data = await this.activitiesSlotRepo.createSlot(dto);

    return {
      success: true,
      message: 'Activity slot created successfully',
      data: data,
    };
  }

  async updateSlot(slotId: string, dto: UpdateActivitySlotsDto) {
    const data = await this.activitiesSlotRepo.updateSlot(slotId, dto);

    return {
      success: true,
      message: 'Activity slot updated successfully',
      data: data,
    };
  }
}
