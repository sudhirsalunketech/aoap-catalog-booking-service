import {
  ActivitySlotsRepo,
  CreateActivitySlotsDto,
  UpdateActivitySlotsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivitiesSlotsService {
  private readonly context = ActivitiesSlotsService.name;

  constructor(
    private readonly activitiesSlotRepo: ActivitySlotsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getSlotById(slotId: string) {
    this.logger.log('Attempting to find slot by id...', this.context, {
      slotId,
    });

    const data = await this.activitiesSlotRepo.getSlotDetailById(slotId);

    this.logger.log('Activity slot found successfully', this.context, data);

    return {
      success: true,
      message: 'Activity slot found successfully',
      data: data,
    };
  }

  async createSlot(dto: CreateActivitySlotsDto) {
    this.logger.log('Attempting to create slot...', this.context, dto);

    const data = await this.activitiesSlotRepo.createSlot(dto);

    this.logger.log('Activity slot created successfully', this.context, data);

    return {
      success: true,
      message: 'Activity slot created successfully',
      data: data,
    };
  }

  async updateSlot(slotId: string, dto: UpdateActivitySlotsDto) {
    this.logger.log('Attempting to update slot...', this.context, {
      slotId,
      dto,
    });

    const data = await this.activitiesSlotRepo.updateSlot(slotId, dto);

    this.logger.log('Activity slot updated successfully', this.context, data);

    return {
      success: true,
      message: 'Activity slot updated successfully',
      data: data,
    };
  }

  async deleteSlot(slotId: string) {
    this.logger.log('Attempting to delete slot...', this.context, {
      slotId,
    });

    await this.activitiesSlotRepo.deleteSlot(slotId);

    this.logger.log('Activity slot deleted successfully', this.context, {
      slotId,
    });

    return {
      success: true,
      message: 'Activity slot deleted successfully',
    };
  }
}
