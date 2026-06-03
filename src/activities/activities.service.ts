import {
  ActivitiesRepo,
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
  removeAuditFields,
  S3Service,
  UpdateActivityDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ActivitiesService {
  private readonly context = ActivitiesService.name;

  constructor(
    private readonly activitiesRepo: ActivitiesRepo,
    private readonly logger: WinstonLogger,
    private readonly s3Service: S3Service,
  ) {}

  async getActivityById(id: string) {
    this.logger.log('Fetching activity by id...', this.context, { id });

    const data = await this.activitiesRepo.getActivityById(id);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Activity fetched by id successfully', this.context, {
      id,
    });

    return {
      success: true,
      message: 'Activity fetched successfully',
      data: cleanedData,
    };
  }

  async getAllActivities(dto: FindAllActivitiesDto) {
    this.logger.log('Fetching all activities', this.context, dto);

    const result = await this.activitiesRepo.getAllActivities(dto);

    const data = result.data || [];
    const total = result.total || 0;

    const cleanedData = removeAuditFields(data);

    this.logger.log('Activities fetched successfully', this.context, {
      count: cleanedData?.length,
      total: total,
    });

    return {
      success: true,
      message: 'Activities fetched successfully',
      data: cleanedData,
      total,
    };
  }

  async getAllActivitiesWithBookings(dto: FindAllActivitiesWithBookings) {
    this.logger.log('Fetching all activity with bookings...', this.context);

    const result = await this.activitiesRepo.getAllActivitiesWithBookings(dto);

    const data = result.data || [];
    const total = result.total || 0;

    this.logger.log(
      'Fetched all activity with bookings successfully',
      this.context,
      {
        total,
      },
    );

    return {
      success: true,
      message: 'Fetched all activity with bookings successfully',
      data,
      total,
    };
  }

  async getAllAssignableActivities(dto: FindAssignableActivities) {
    this.logger.log('Fetching all assignable activities', this.context);

    const result = await this.activitiesRepo.getAllAssignableActivities(dto);

    const data = result.data || [];
    const total = result.total || 0;

    const cleanedData = removeAuditFields(data);

    this.logger.log(
      'Assignable activities fetched successfully',
      this.context,
      {
        count: cleanedData?.length,
        total: total,
      },
    );

    return {
      success: true,
      message: 'Assignable activities fetched successfully',
      data: cleanedData,
      total,
    };
  }

  async getActivityTimeSlotData(dto: ActivitySlotsData) {
    this.logger.log(
      'Attempting to find time slot data of activities...',
      this.context,
      dto,
    );

    const data = await this.activitiesRepo.getActivitySlotsData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log(
      'Found time slot data of activities successfully',
      this.context,
      dto,
    );
    return {
      success: true,
      message: 'Found time slot data of activities successfully',
      data: cleanedData,
    };
  }

  async createActivity(dto: CreateActivityDto, files: Express.Multer.File[]) {
    this.logger.log('Attempting to create activity...', this.context, dto);

    // Handle new image uploads
    const uploadedUrls: string[] = [];

    for (const file of files) {
      const fileData = file.originalname?.split('.');
      const fileExtension = fileData[fileData.length - 1];

      const uniqueKey = `public/catalog/activities/${uuidv4()}.${fileExtension}`;

      this.logger.log('Attempting to upload the image file...', this.context, {
        file: uniqueKey,
      });
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      const fileUrl = response.url;
      this.logger.log('Uploaded the image file successfully', this.context, {
        file: fileUrl,
      });

      uploadedUrls.push(fileUrl);
    }

    dto.images = uploadedUrls;

    this.logger.log('Images uploaded successfully', this.context, {
      uploadedImagesCount: uploadedUrls.length,
    });

    const result = await this.activitiesRepo.createActivity(dto);

    this.logger.log('Activity created successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Activity created successfully',
      data: result,
    };
  }

  async createActivityBasicInfo(dto: ActivityBasicInfoDataDto) {
    this.logger.log(
      'Attempting to create activity basic information...',
      this.context,
      dto,
    );

    const activityBasicInfo =
      await this.activitiesRepo.createActivityBasicInfo(dto);

    this.logger.log(
      'Activity basic information created successfully',
      this.context,
      dto,
    );

    return {
      success: true,
      message: 'Activity basic information created successfully',
      data: activityBasicInfo,
    };
  }

  async updateActivityBasicInfo(
    activityId: string,
    dto: ActivityBasicInfoDataDto,
  ) {
    this.logger.log(
      'Attempting to update activity basic information...',
      this.context,
      dto,
    );

    const activityBasicInfo = await this.activitiesRepo.updateActivityBasicInfo(
      activityId,
      dto,
    );

    this.logger.log(
      'Activity basic information updated successfully',
      this.context,
      dto,
    );

    return {
      success: true,
      message: 'Activity basic information updated successfully',
      data: activityBasicInfo,
    };
  }

  async updateActivityAdditionalInfo(
    activityId: string,
    dto: ActivityAdditionalDataDto,
  ) {
    this.logger.log(
      'Attempting to update activity additional information...',
      this.context,
      dto,
    );

    const activityAdditionalInfo =
      await this.activitiesRepo.updateActivityAdditionalInfo(activityId, dto);

    this.logger.log(
      'Activity additional information updated successfully',
      this.context,
      dto,
    );

    return {
      success: true,
      message: 'Activity additional information updated successfully',
      data: activityAdditionalInfo,
    };
  }

  async updateActivity(
    id: string,
    dto: UpdateActivityDto,
    files: Express.Multer.File[],
  ) {
    this.logger.log('Updating activity...', this.context);

    // Fetch current activity to know existing images
    const activity = await this.activitiesRepo.getActivityById(id);

    // Handle new image uploads
    const uploadedUrls: string[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData?.[fileData.length - 1] || 'jpg';

        const uniqueKey = `public/catalog/activities/${uuidv4()}.${fileExtension}`;

        this.logger.log('Uploading image...', this.context, {
          file: uniqueKey,
        });

        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        uploadedUrls.push(response.url);

        this.logger.log('Image uploaded successfully', this.context, {
          url: response.url,
        });
      }
    }

    // Normalize deletedImages (handle both string and array input)
    let deletedImages: string[] = [];
    if (dto.deletedImages) {
      try {
        deletedImages = Array.isArray(dto.deletedImages)
          ? dto.deletedImages
          : JSON.parse(dto.deletedImages);

        // Ensure it's an array of strings
        if (!Array.isArray(deletedImages)) {
          deletedImages = [];
        }
      } catch (error) {
        this.logger.warn('Failed to parse deletedImages', this.context, {
          error,
        });
        deletedImages = [];
      }
    }

    // Get current images from the existing activity
    const currentImages: string[] = Array.isArray(activity.product.images)
      ? activity.product.images
      : [];

    // Build final images list:
    // Start with current images
    let finalImages = [...currentImages];

    // Remove deleted images (only if they actually exist in current images)
    if (deletedImages.length > 0) {
      this.logger.log('Removing deleted images...', this.context, {
        deletedImages,
        currentImagesCount: currentImages.length,
      });

      // Delete from S3
      for (const imageUrl of deletedImages) {
        try {
          // Extract key from URL (more robust version)
          const key = this.extractS3KeyFromUrl(imageUrl);
          if (key) {
            await this.s3Service.deleteObject(key);
            this.logger.log('Deleted image from S3', this.context, { key });
          }
        } catch (error) {
          this.logger.log('Failed to delete image from S3', this.context, {
            imageUrl,
            error,
          });
          // Continue with other deletions (don't fail the whole update)
        }
      }

      // Filter out deleted images from final list
      const deletedSet = new Set(deletedImages);
      finalImages = finalImages.filter((url) => !deletedSet.has(url));
    }

    // Add newly uploaded images
    finalImages = [...finalImages, ...uploadedUrls];

    // Update dto with final images
    dto.images = finalImages;

    // Update activity in database
    const result = await this.activitiesRepo.updateActivity(id, dto);

    this.logger.log('Activity updated successfully', this.context, {
      newImagesCount: finalImages.length,
      uploaded: uploadedUrls.length,
      deleted: deletedImages.length,
    });

    return {
      success: true,
      message: 'Activity updated successfully',
      data: result,
    };
  }

  async getActivityUnitAvailability(
    activityId: string,
    dto: ActivityUnitAvailabilityDto,
  ) {
    this.logger.log(
      'Attempting to get activity units availability details...',
      this.context,
      {
        activityId,
        dto,
      },
    );

    const data = await this.activitiesRepo.getActivityUnitAvailability(
      activityId,
      dto,
    );

    this.logger.log('Fetched activity unit availability details', this.context);

    return {
      success: true,
      message: 'Fetched activity unit availability details',
      data: data,
    };
  }

  async getBookingGuestsList(
    bookingId: string,
    dto: BookingGuestsListQueryDto,
  ) {
    this.logger.log('Attempting to get booking guest list...', this.context, {
      bookingId,
      dto,
    });

    const data = await this.activitiesRepo.getBookingGuestsList(bookingId, dto);

    this.logger.log('Fetched activity unit availability details', this.context);

    return {
      success: true,
      message: 'Fetched activity unit availability details',
      data: data,
    };
  }

  async getActivitySlotAvailabilitySummary(
    dto: ActivitySlotAvailabilitySummaryDto,
  ) {
    const payload = dto as ActivitySlotAvailabilitySummaryDto &
      Record<string, unknown>;

    if ('startDateTime' in payload || 'endDateTime' in payload) {
      throw new BadRequestException(
        'Use startDate and endDate only. startDateTime and endDateTime are not supported.',
      );
    }

    if (!dto.startDate || !dto.endDate) {
      throw new BadRequestException('startDate and endDate are required');
    }

    const startDateTime = this.parseSummaryDateInput(dto.startDate, 'start');
    const endDateTime = this.parseSummaryDateInput(dto.endDate, 'end');

    if (startDateTime > endDateTime) {
      throw new BadRequestException(
        'startDate must be less than or equal to endDate',
      );
    }

    this.logger.log(
      'Attempting to fetch activity slot availability summary...',
      this.context,
      dto,
    );

    // Reuse existing activity fetch to ensure activity exists.
    const activity = await this.activitiesRepo.getActivityById(dto.activityId);

    if (!activity.isActive || !activity.product?.isActive) {
      throw new ConflictException('Activity is inactive');
    }

    // Capacity priority:
    // 1) Sum active slot-master capacities if configured
    // 2) Fallback to activity totalCapacity
    const activeSlotMasters = (activity.slotsMasters || []).filter(
      (slot) => slot.isActive,
    );

    const totalSlotCountFromMaster = activeSlotMasters.reduce(
      (sum, slot) =>
        slot.slotCapacity > 0 && Number.isFinite(slot.slotCapacity)
          ? sum + slot.slotCapacity
          : sum,
      0,
    );

    const totalSlotCount =
      totalSlotCountFromMaster > 0
        ? totalSlotCountFromMaster
        : Math.max(0, Number(activity.totalCapacity || 0));

    const startDate = new Date(startDateTime);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(endDateTime);
    endDate.setHours(0, 0, 0, 0);

    let assignedBookedCount = 0;

    for (
      let currentDate = new Date(startDate);
      currentDate <= endDate;
      currentDate.setDate(currentDate.getDate() + 1)
    ) {
      const availability =
        await this.activitiesRepo.getActivityUnitAvailability(dto.activityId, {
          date: new Date(currentDate),
        });

      assignedBookedCount += Number(availability.totalBooked || 0);
    }

    const availableSlotCount = Math.max(
      totalSlotCount - assignedBookedCount,
      0,
    );

    const utilizationPercent =
      totalSlotCount > 0
        ? Number(((assignedBookedCount / totalSlotCount) * 100).toFixed(2))
        : 0;

    const data = {
      activityId: String(dto.activityId),
      activityName: String(activity.product?.name || ''),
      activityStatus: 'ACTIVE',
      totalSlotCount,
      assignedBookedCount,
      availableSlotCount,
      utilizationPercent,
    };

    this.logger.log(
      'Fetched activity slot availability summary successfully',
      this.context,
      data,
    );

    return {
      success: true,
      message: 'Activity slot availability summary fetched successfully',
      data,
    };
  }

  private parseSummaryDateInput(
    input: string,
    boundary: 'start' | 'end',
  ): Date {
    const raw = String(input || '').trim();
    const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

    if (dateOnlyPattern.test(raw)) {
      const normalized =
        boundary === 'start' ? `${raw}T00:00:00` : `${raw}T23:59:59`;
      const parsed = new Date(normalized);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException(
          'Invalid date format for startDate or endDate',
        );
      }
      return parsed;
    }

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(
        'Invalid date format for startDate or endDate',
      );
    }

    return parsed;
  }

  private extractS3KeyFromUrl(url: string): string | null {
    try {
      // Handle different possible URL formats
      if (url.includes('.amazonaws.com/')) {
        return url.split('.amazonaws.com/')[1];
      }

      // Alternative: if it's already a key or contains the bucket path
      if (url.startsWith('public/')) {
        return url;
      }

      // Fallback: try to parse as URL
      const parsedUrl = new URL(url);
      return parsedUrl.pathname.substring(1); // remove leading '/'
    } catch {
      return null;
    }
  }
}
