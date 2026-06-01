import {
  ActivityAdditionalDataDto,
  ActivityBasicInfoDataDto,
  ActivitySlotAvailabilitySummaryDto,
  ActivitySlotsData,
  ActivityUnitAvailabilityDto,
  BookingGuestsListQueryDto,
  CreateActivityDto,
  FindAllActivitiesDto,
  FindAllActivitiesWithBookings,
  FindAssignableActivities,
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
  Req,
  UploadedFiles,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ActivitiesService } from './activities.service';

@ApiTags('Activities')
@Controller('master/activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('')
  async getAllActivities(@Query() dto: FindAllActivitiesDto) {
    return this.activitiesService.getAllActivities(dto);
  }

  @Get('bookings')
  async getAllActivitiesWithBookings(
    @Query() dto: FindAllActivitiesWithBookings,
  ) {
    return this.activitiesService.getAllActivitiesWithBookings(dto);
  }

  @Get('assignable')
  async getAllAssignableActivities(@Query() dto: FindAssignableActivities) {
    return this.activitiesService.getAllAssignableActivities(dto);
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

  @Post('slot-availability-summary')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get activity slot availability summary',
    description:
      'Returns activity-level slot availability between startDate and endDate. Supports single-day (same date) and date-range requests.',
  })
  @ApiBody({
    type: ActivitySlotAvailabilitySummaryDto,
    description: 'Activity and date window for slot availability summary',
    examples: {
      singleDay: {
        summary: 'Single-day summary',
        value: {
          activityId: '123',
          startDate: '2026-04-25',
          endDate: '2026-04-25',
        },
      },
      dateRange: {
        summary: 'Date-range summary',
        value: {
          activityId: '123',
          startDate: '2026-04-01',
          endDate: '2026-04-30',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Activity slot availability summary fetched successfully',
    schema: {
      example: {
        success: true,
        message: 'Activity slot availability summary fetched successfully',
        data: {
          activityId: '123',
          activityName: 'ATV Desert Ride',
          activityStatus: 'ACTIVE',
          totalSlotCount: 30,
          assignedBookedCount: 12,
          availableSlotCount: 18,
          utilizationPercent: 40.0,
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid payload or date validation failed',
    schema: {
      example: {
        statusCode: 400,
        message:
          'Use startDate and endDate only. startDateTime and endDateTime are not supported.',
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Activity not found',
    schema: {
      example: {
        statusCode: 404,
        message: 'Activity with ID 123 not found',
        error: 'Not Found',
      },
    },
  })
  @ApiResponse({
    status: 409,
    description: 'Activity is inactive',
    schema: {
      example: {
        statusCode: 409,
        message: 'Activity is inactive',
        error: 'Conflict',
      },
    },
  })
  async getActivitySlotAvailabilitySummary(
    @Req()
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
    @Body() dto: ActivitySlotAvailabilitySummaryDto,
  ) {
    this.ensureAuthenticatedRequest(req);
    return this.activitiesService.getActivitySlotAvailabilitySummary(dto);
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

  private ensureAuthenticatedRequest(
    req: Request & {
      user?: { sub?: string | number; userId?: string | number };
    },
  ): void {
    const guestIdFromUser = (req.user?.sub ?? req.user?.userId)?.toString();
    const rawGuestIdHeader =
      req.headers['x-aoap-sub'] ??
      req.headers['x-guest-id'] ??
      req.headers['x-guestid'];
    const guestIdFromHeader = Array.isArray(rawGuestIdHeader)
      ? rawGuestIdHeader[0]
      : rawGuestIdHeader;
    const guestId = guestIdFromUser ?? guestIdFromHeader?.toString();

    const authHeader = req.headers['authorization'];
    const bearerToken =
      (Array.isArray(authHeader) ? authHeader[0] : authHeader) ?? '';

    if (!guestId && !bearerToken.startsWith('Bearer ')) {
      throw new UnauthorizedException('User not authenticated');
    }
  }
}
