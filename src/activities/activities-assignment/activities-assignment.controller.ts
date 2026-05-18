import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ActivitiesAssignmentService } from './activities-assignment.service';
import {
  CreateMultipleActivityAssignmentsDto,
  FindActivityAssignmentDataDto,
  FindBookingActivityAssigmentDataDto,
  UpdateActivityAssignmentDto,
} from '@aoap/aoap-data-layer';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Activity Assignments')
@Controller('master/activities-assignments')
export class ActivitiesAssignmentController {
  constructor(
    private readonly activityScheduleService: ActivitiesAssignmentService,
  ) {}

  @Get('trip-planner')
  async getBookingActivityAssignmentData(
    @Query() dto: FindBookingActivityAssigmentDataDto,
  ) {
    return this.activityScheduleService.getBookingActivityAssignmentData(dto);
  }

  @Get('slots-details')
  async getActivityAssignment(@Query() dto: FindActivityAssignmentDataDto) {
    return this.activityScheduleService.getActivityAssignmentData(dto);
  }

  @Post('')
  async createActivityAssignment(
    @Body() dto: CreateMultipleActivityAssignmentsDto,
  ) {
    return this.activityScheduleService.createActivityAssignment(dto);
  }

  @Put(':assignmentId')
  async updateActivityAssignment(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateActivityAssignmentDto,
  ) {
    return this.activityScheduleService.updateActivityAssignment(
      assignmentId,
      dto,
    );
  }

  @Delete(':assignmentId')
  async deleteActivityAssignment(@Param('assignmentId') assignmentId: string) {
    return this.activityScheduleService.deleteActivityAssignment(assignmentId);
  }
}
