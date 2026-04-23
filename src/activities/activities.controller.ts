import {
  ActivityAdditionalDataDto,
  ActivityBasicInfoDataDto,
  ActivitySlotsData,
  ActivityUnitAvailabilityDto,
  BookingGuestsListQueryDto,
  CreateActivityDto,
  FindAllActivitiesDto,
  UpdateActivityDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import { ActivitiesService } from './activities.service';

@Controller('master/activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('')
  async getAllActivities(@Query() dto: FindAllActivitiesDto) {
    return this.activitiesService.getAllActivities(dto);
  }

  @Get(':id')
  async getActivityById(@Param('id') id: string) {
    return this.activitiesService.getActivityById(id);
  }

  @Get(':bookingId/booking-guests')
  async getBookingGuestsList(
    @Param('bookingId') bookingId: string,
    @Query() dto: BookingGuestsListQueryDto,
  ) {
    return this.activitiesService.getBookingGuestsList(bookingId, dto);
  }

  @Get(':activityId/units-availability')
  async getActivityUnitAvailability(
    @Param('activityId') activityId: string,
    @Query() dto: ActivityUnitAvailabilityDto,
  ) {
    return this.activitiesService.getActivityUnitAvailability(activityId, dto);
  }

  @Post('time-slot-data')
  async getActivityTimeSlotsData(@Body() dto: ActivitySlotsData) {
    return this.activitiesService.getActivityTimeSlotData(dto);
  }

  @Post('basic-info')
  async createActivityBasicInfo(@Body() dto: ActivityBasicInfoDataDto) {
    return this.activitiesService.createActivityBasicInfo(dto);
  }

  @Put('basic-info/:activityId')
  async updateActivityBasicInfo(
    @Param('activityId') activityId: string,
    @Body() dto: ActivityBasicInfoDataDto,
  ) {
    return this.activitiesService.updateActivityBasicInfo(activityId, dto);
  }

  @Put('additional-info/:activityId')
  async updateActivityAdditionalInfo(
    @Param('activityId') activityId: string,
    @Body() dto: ActivityAdditionalDataDto,
  ) {
    return this.activitiesService.updateActivityAdditionalInfo(activityId, dto);
  }

  @Post('')
  @HttpCode(201)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async createActivity(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: CreateActivityDto,
  ) {
    return this.activitiesService.createActivity(dto, files);
  }

  @Put(':id')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async updateActivity(
    @UploadedFiles() files: Express.Multer.File[],
    @Param('id') id: string,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.activitiesService.updateActivity(id, dto, files);
  }
}
