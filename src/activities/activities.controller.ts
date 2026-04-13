import {
  ActivityTimeSlotsData,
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
  async getActivityById(@Param('id') id: number) {
    return this.activitiesService.getActivityById(id);
  }

  @Post('/time-slot-data')
  async getActivityTimeSlotsData(@Body() dto: ActivityTimeSlotsData) {
    return this.activitiesService.getActivityTimeSlotData(dto);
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
    @Param('id') id: number,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.activitiesService.updateActivity(id, dto, files);
  }
}
