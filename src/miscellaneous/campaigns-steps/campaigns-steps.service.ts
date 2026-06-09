import {
  CampaignsStepsRepo,
  CreateCampaignsStepsDto,
  FindAllCampaignsStepsDto,
  UpdateCampaignsStepsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CampaignsStepsService {
  private readonly context = CampaignsStepsService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly campaignsStepsRepo: CampaignsStepsRepo,
  ) {}

  async findAllCampaignsSteps(dto: FindAllCampaignsStepsDto) {
    this.logger.log('Fetching all campaigns steps...', this.context, dto);

    const result = await this.campaignsStepsRepo.findAllCampaignsSteps(dto);
    const data = result.data || [];
    const total = result.total || 0;

    this.logger.log('Fetched all campaigns steps successfully', this.context, {
      totalData: data.length,
      total,
    });

    return {
      success: true,
      message: 'Fetched all campaigns steps successfully',
      data,
      total,
    };
  }

  async createCampaignsSteps(campaignId: string, dto: CreateCampaignsStepsDto) {
    this.logger.log('Creating campaigns steps...', this.context, dto);

    const result = await this.campaignsStepsRepo.createCampaignsSteps(
      campaignId,
      dto,
    );

    this.logger.log('Campaign step created successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Campaign step created successfully',
      data: result,
    };
  }

  async updateCampaignsSteps(
    campaignId: string,
    campaignStepId: string,
    dto: UpdateCampaignsStepsDto,
  ) {
    this.logger.log('Updating campaigns steps...', this.context, {
      campaignId,
      dto,
    });

    const result = await this.campaignsStepsRepo.updateCampaignsSteps(
      campaignId,
      campaignStepId,
      dto,
    );

    this.logger.log('Campaign step updated successfully', this.context, {
      campaignId,
      result,
    });

    return {
      success: true,
      message: 'Campaign step updated successfully',
      data: result,
    };
  }

  async deleteCampaignsSteps(campaignStepId: string) {
    this.logger.log('Deleting campaigns steps...', this.context, {
      campaignStepId,
    });

    const result =
      await this.campaignsStepsRepo.deleteCampaignsSteps(campaignStepId);

    this.logger.log('Campaign step deleted successfully', this.context, {
      campaignStepId,
      result,
    });

    return {
      success: true,
      message: 'Campaign step deleted successfully',
      data: result,
    };
  }
}
