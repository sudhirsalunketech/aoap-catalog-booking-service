import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreateCampaignsDto,
  FindAllCampaignsDto,
  UpdateCampaignsDto,
} from '@aoap/aoap-data-layer';
import { ApiTags } from '@nestjs/swagger';

import { CampaignsService } from './campaigns.service';
import { CampaignsCookieGuard } from './campaigns.guard';

@ApiTags('Campaigns')
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @UseGuards(CampaignsCookieGuard)
  @Get('check')
  checkCampaigns() {
    return this.campaignsService.checkCampaigns();
  }

  @Get()
  async findAllCampaigns(@Query() dto: FindAllCampaignsDto) {
    return await this.campaignsService.findAllCampaigns(dto);
  }

  @Post()
  async createCampaigns(@Body() dto: CreateCampaignsDto) {
    return await this.campaignsService.createCampaigns(dto);
  }

  @Put(':campaignId')
  async updateCampaigns(
    @Param('campaignId') campaignId: string,
    @Body() dto: UpdateCampaignsDto,
  ) {
    return await this.campaignsService.updateCampaigns(campaignId, dto);
  }

  @Delete(':campaignId')
  async deleteCampaigns(@Param('campaignId') campaignId: string) {
    return await this.campaignsService.deleteCampaigns(campaignId);
  }
}
