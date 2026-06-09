import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { CampaignsStepsService } from './campaigns-steps.service';
import {
  CreateCampaignsStepsDto,
  FindAllCampaignsStepsDto,
  UpdateCampaignsStepsDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Campaigns Steps')
@Controller('campaigns/:campaignId/steps')
export class CampaignsStepsController {
  constructor(private readonly campaignsStepService: CampaignsStepsService) {}

  @Get()
  async findAllCampaignsSteps(@Query() dto: FindAllCampaignsStepsDto) {
    return await this.campaignsStepService.findAllCampaignsSteps(dto);
  }

  @Post()
  async createCampaignsSteps(
    @Param('campaignId') campaignId: string,
    @Body() dto: CreateCampaignsStepsDto,
  ) {
    return await this.campaignsStepService.createCampaignsSteps(
      campaignId,
      dto,
    );
  }

  @Put(':campaignStepId')
  async updateCampaignsSteps(
    @Param('campaignStepId') campaignStepId: string,
    @Param('campaignId') campaignId: string,
    @Body() dto: UpdateCampaignsStepsDto,
  ) {
    return await this.campaignsStepService.updateCampaignsSteps(
      campaignId,
      campaignStepId,
      dto,
    );
  }

  @Delete(':campaignStepId')
  async deleteCampaignsSteps(@Param('campaignStepId') campaignStepId: string) {
    return await this.campaignsStepService.deleteCampaignsSteps(campaignStepId);
  }
}
