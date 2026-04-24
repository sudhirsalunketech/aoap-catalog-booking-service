import {
  ActivityAssignmentRepo,
  CreateMultipleActivityAssignmentsDto,
  FindActivityAssignmentDataDto,
  FindBookingActivityAssigmentDataDto,
  removeAuditFields,
  UpdateActivityAssignmentDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivitiesAssignmentService {
  private readonly context = ActivitiesAssignmentService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly activityAssignmentRepo: ActivityAssignmentRepo,
  ) {}

  async getBookingActivityAssignmentData(
    dto: FindBookingActivityAssigmentDataDto,
  ) {
    this.logger.log(
      'Attempting to found booking activity assignment...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.getBookingActivityAssignmentData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found booking activity assignment data', this.context);

    return {
      success: true,
      message: 'Found booking activity assignment data',
      data: cleanedData,
    };
  }

  async getActivityAssignmentData(dto: FindActivityAssignmentDataDto) {
    this.logger.log(
      'Attempting to found activity assignment data...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.getActivityAssignmentData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found activity assignment data', this.context);

    return {
      success: true,
      message: 'Found activity assignment data',
      data: cleanedData,
    };
  }

  async createActivityAssignment(dto: CreateMultipleActivityAssignmentsDto) {
    this.logger.log(
      'Attempting to create activity assignment data...',
      this.context,
      dto,
    );

    const data =
      await this.activityAssignmentRepo.createActivityAssignment(dto);

    this.logger.log('Created activity assignment data', this.context);

    return {
      success: true,
      message: 'Created activity assignment data',
      data: data,
    };
  }

  async updateActivityAssignment(
    assignmentId: string,
    dto: UpdateActivityAssignmentDto,
  ) {
    this.logger.log(
      'Attempting to update activity assignment data...',
      this.context,
      dto,
    );

    const data = await this.activityAssignmentRepo.updateActivityAssignment(
      assignmentId,
      dto,
    );

    this.logger.log('Updated activity assignment data', this.context);

    return {
      success: true,
      message: 'Updated activity assignment data',
      data: data,
    };
  }

  async deleteActivityAssignment(assignmentId: string, bookingId?: string) {
    this.logger.log(
      'Attempting to delete activity assignment...',
      this.context,
      { assignmentId, bookingId },
    );

    await this.activityAssignmentRepo.deleteActivityAssignment(
      assignmentId,
      bookingId,
    );

    this.logger.log('Deleted activity assignment', this.context, {
      assignmentId,
    });

    return {
      success: true,
      message: 'Activity assignment removed successfully',
    };
  }
}
