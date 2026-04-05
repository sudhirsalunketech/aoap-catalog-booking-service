import {
  CatalogActivitiesRepo,
  CreateActivityDto,
  FindAllActivitiesDto,
  S3Service,
  UpdateActivityDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ActivitiesService {
  private readonly context = ActivitiesService.name;

  constructor(
    private readonly activitiesRepo: CatalogActivitiesRepo,
    private readonly logger: WinstonLogger,
    private readonly s3Service: S3Service,
  ) {}

  async getActivityById(id: number) {
    this.logger.log('Fetching activity by id...', this.context, { id });

    const result = await this.activitiesRepo.getActivityById(id);

    this.logger.log('Activity fetched by id successfully', this.context, {
      id,
      result,
    });

    return {
      success: true,
      message: 'Activity fetched successfully',
      data: result,
    };
  }

  async getAllActivities(dto: FindAllActivitiesDto) {
    this.logger.log('Fetching all activities', this.context);

    const result = await this.activitiesRepo.getAllProductActivities(dto);

    this.logger.log('Activities fetched successfully', this.context, {
      count: result.data?.length,
      total: result.total,
    });

    return {
      success: true,
      message: 'Activities fetched successfully',
      ...result,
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

  async updateActivity(
    id: number,
    dto: UpdateActivityDto,
    files: Express.Multer.File[],
  ) {
    this.logger.log('Updating activity', this.context);

    // Handle new image uploads
    const uploadedUrls: string[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        // Handle S3 upload
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/activities/${uuidv4()}.${fileExtension}`;

        this.logger.log('Attempting to upload image file...', this.context, {
          file: uniqueKey,
        });
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded image file successfully', this.context, {
          file: fileUrl,
        });
        uploadedUrls.push(fileUrl);
      }
    }

    this.logger.log('Images uploaded successfully', this.context, {
      uploadedImagesCount: uploadedUrls.length,
    });

    // delete the deleted images from the bucket
    if (dto.deletedImages) {
      const deleted = Array.isArray(dto.deletedImages)
        ? dto.deletedImages
        : JSON.parse(dto.deletedImages);

      for (const imageUrl of deleted) {
        const key = imageUrl.split('.amazonaws.com/')[1];
        this.logger.log('Attempting to delete image file...', this.context, {
          file: key,
        });
        await this.s3Service.deleteObject(key);
        this.logger.log('Deleted image file successfully', this.context, {
          file: key,
        });
      }
    }

    this.logger.log('Images deleted successfully', this.context, {
      deletedImagesCount: dto.deletedImages?.length,
    });

    dto.images = uploadedUrls;

    const result = await this.activitiesRepo.updateActivity(id, dto);

    this.logger.log('Activity updated successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Activity updated successfully',
      data: result,
    };
  }
}
