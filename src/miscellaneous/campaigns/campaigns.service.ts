import {
  CampaignsRepo,
  CreateCampaignsDto,
  FindAllCampaignsDto,
  UpdateCampaignsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CampaignsService {
  private readonly context = CampaignsService.name;

  constructor(
    private readonly campaignsRepo: CampaignsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  checkCampaigns() {
    return {
      success: true,
      message: 'Campaign session is valid',
    };
  }

  async findAllCampaigns(dto: FindAllCampaignsDto) {
    this.logger.log('Fetching all campaigns...', this.context, dto);

    const result = await this.campaignsRepo.findAllCampaigns(dto);
    const data = result.data || [];
    const total = result.total || 0;

    this.logger.log('Fetched all campaigns successfully', this.context, {
      totalData: data.length,
      total,
    });

    return {
      success: true,
      message: 'Fetched all campaigns successfully',
      data,
      total,
    };
  }

  async createCampaigns(dto: CreateCampaignsDto) {
    this.logger.log('Creating campaigns...', this.context, dto);

    const result = await this.campaignsRepo.createCampaign(dto);

    this.logger.log('Campaign created successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Campaign created successfully',
      data: result,
    };
  }

  async updateCampaigns(campaignId: string, dto: UpdateCampaignsDto) {
    this.logger.log('Updating campaigns...', this.context, { campaignId, dto });

    const result = await this.campaignsRepo.updateCampaign(campaignId, dto);

    this.logger.log('Campaign updated successfully', this.context, {
      campaignId,
      result,
    });

    return {
      success: true,
      message: 'Campaign updated successfully',
      data: result,
    };
  }

  async deleteCampaigns(campaignId: string) {
    this.logger.log('Deleting campaigns...', this.context, { campaignId });

    const result = await this.campaignsRepo.deleteCampaign(campaignId);

    this.logger.log('Campaign deleted successfully', this.context, {
      campaignId,
      result,
    });

    return {
      success: true,
      message: 'Campaign deleted successfully',
      data: result,
    };
  }
}
