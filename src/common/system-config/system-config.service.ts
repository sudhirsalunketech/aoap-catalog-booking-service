import {
  CreateSystemConfigDto,
  FindSystemConfigDto,
  SystemConfigRepo,
  UpdateSystemConfigDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class SystemConfigService {
  private readonly context = SystemConfigService.name;

  constructor(
    private readonly systemConfigRepo: SystemConfigRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async findAll(dto: FindSystemConfigDto) {
    this.logger.log('Fetching system configurations', this.context, { dto });
    const result = await this.systemConfigRepo.findAll(dto);

    // If includeDetails is explicitly false or undefined, return only key-value pairs
    // Note: includeDetails defaults to false, so we return simplified unless explicitly true
    if (dto.includeDetails !== true) {
      const simplifiedData = result.data.reduce(
        (acc, config) => {
          const raw = config.configValue;
          if (raw.trim().toLowerCase() !== 'false') {
            acc[config.configKey] = config.configValue;
          }
          return acc;
        },
        {} as Record<string, string>,
      );

      this.logger.log(
        'System configurations retrieved successfully (simplified)',
        this.context,
        {
          count: Object.keys(simplifiedData).length,
          includeDetails: dto.includeDetails,
        },
      );

      return simplifiedData;
    }

    // Return full details
    this.logger.log(
      'System configurations retrieved successfully',
      this.context,
      {
        count: result.data.length,
        total: result.total,
      },
    );
    return result;
  }

  async findById(id: string) {
    this.logger.log('Fetching system configuration by ID', this.context, {
      id,
    });
    const result = await this.systemConfigRepo.findById(id);
    this.logger.log(
      'System configuration retrieved successfully',
      this.context,
      {
        id,
        configKey: result.configKey,
      },
    );
    return {
      success: true,
      message: 'System configuration retrieved successfully',
      data: result,
    };
  }

  async findByKey(key: string) {
    this.logger.log('Fetching system configuration by key', this.context, {
      key,
    });
    const result = await this.systemConfigRepo.findByKey(key);
    this.logger.log(
      'System configuration retrieved successfully',
      this.context,
      {
        key,
        id: result.sysConfId,
      },
    );
    return result;
  }

  async create(dto: CreateSystemConfigDto) {
    this.logger.log('Creating system configuration', this.context, {
      configKey: dto.configKey,
      portalScope: dto.portalScope,
      isFeatureToggle: dto.isFeatureToggle,
    });
    const result = await this.systemConfigRepo.create(dto);
    this.logger.log('System configuration created successfully', this.context, {
      id: result.sysConfId,
      configKey: result.configKey,
    });
    return result;
  }

  async update(id: string, dto: UpdateSystemConfigDto) {
    this.logger.log('Updating system configuration', this.context, {
      id,
      updates: Object.keys(dto),
    });
    const result = await this.systemConfigRepo.update(id, dto);
    this.logger.log('System configuration updated successfully', this.context, {
      id,
      configKey: result.configKey,
    });
    return {
      success: true,
      message: 'System configuration updated successfully',
      data: result,
    };
  }

  async delete(id: string) {
    this.logger.log(
      'Deleting system configuration (soft delete)',
      this.context,
      { id },
    );
    const result = await this.systemConfigRepo.delete(id);
    this.logger.log('System configuration deleted successfully', this.context, {
      id,
      configKey: result.configKey,
    });
    return result;
  }

  async activate(id: string) {
    this.logger.log('Activating system configuration', this.context, { id });
    const result = await this.systemConfigRepo.activate(id);
    this.logger.log(
      'System configuration activated successfully',
      this.context,
      {
        id,
        configKey: result.configKey,
      },
    );
    return result;
  }
}
