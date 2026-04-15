import {
  ActivityScheduleMasterRepo,
  FindActivityScheduleMasterDataDto,
  FindActivityScheduleMasterDto,
  removeAuditFields,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivitiesScheduleMasterService {
  private readonly context = ActivityScheduleMasterRepo.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly activityScheduleMasterRepo: ActivityScheduleMasterRepo,
  ) {}

  async getBookingActivityScheduleData(dto: FindActivityScheduleMasterDto) {
    this.logger.log(
      'Attempting to found activity schedule master...',
      this.context,
      dto,
    );

    const data =
      await this.activityScheduleMasterRepo.getBookingActivityScheduleData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found activity schedule master data', this.context);

    return {
      success: true,
      messgae: 'Found activity schedule master data',
      data: cleanedData,
    };
  }

  async getActivityScheduleMasterData(dto: FindActivityScheduleMasterDataDto) {
    this.logger.log(
      'Attempting to found activity schedule master...',
      this.context,
      dto,
    );

    const data =
      await this.activityScheduleMasterRepo.getActivityScheduleMasterData(dto);

    const cleanedData = removeAuditFields(data);

    this.logger.log('Found activity schedule master data', this.context);

    return {
      success: true,
      messgae: 'Found activity schedule master data',
      data: cleanedData,
    };
  }
}
