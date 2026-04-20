import {
  ActivityStaffMappingRepo,
  CreateActivityStaffMappingDto,
  FindActivityStaffMappingDto,
  removeAuditFields,
  UpdateActivityStaffMappingDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivityStaffMappingService {
  private readonly context = ActivityStaffMappingService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly activityStaffMappingRepo: ActivityStaffMappingRepo,
  ) {}

  async findAll(dto: FindActivityStaffMappingDto) {
    this.logger.log('Fetching activity staff mappings...', this.context, dto);
    const staffActivityMappings =
      await this.activityStaffMappingRepo.findAll(dto);

    // Flatten product + activity-type labels for API consumers (nested relations stay on `activity`).
    const mappingsWithProductAndActivityTypeNames = staffActivityMappings.map(
      (row) => {
        const activity = row.activity;
        return {
          ...row,
          productName: activity?.product?.name ?? null,
          activityTypeName: activity?.activityType?.name ?? null,
        };
      },
    );

    const cleanedActivityStaffMappingDetail = removeAuditFields(
      mappingsWithProductAndActivityTypeNames,
      [
        'passwordHash',
        'failedAttempts',
        'accountLockExpiry',
        'lastLogin',
        'staff.staffId',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        'isActive',
        'activity.isActive',
        'product.isActive',
        'activityType.isActive',
      ],
    );

    return {
      success: true,
      message: 'Activity staff mappings fetched successfully',
      data: cleanedActivityStaffMappingDetail,
    };
  }

  async create(
    dto: CreateActivityStaffMappingDto,
    actorStaffId: string | null,
  ) {
    this.logger.log('Creating activity staff mapping...', this.context, dto);
    const data = await this.activityStaffMappingRepo.create(dto, actorStaffId);

    return {
      success: true,
      message: 'Activity staff mapping created successfully',
      data,
    };
  }

  async update(
    id: string,
    dto: UpdateActivityStaffMappingDto,
    actorStaffId: string | null,
  ) {
    this.logger.log('Updating activity staff mapping...', this.context, {
      id,
      ...dto,
    });
    const data = await this.activityStaffMappingRepo.update(
      id,
      dto,
      actorStaffId,
    );

    return {
      success: true,
      message: 'Activity staff mapping updated successfully',
      data,
    };
  }

  async remove(id: string) {
    this.logger.log('Deleting activity staff mapping...', this.context, { id });
    const data = await this.activityStaffMappingRepo.remove(id);

    return {
      success: true,
      message: 'Activity staff mapping deleted successfully',
      data,
    };
  }
}
