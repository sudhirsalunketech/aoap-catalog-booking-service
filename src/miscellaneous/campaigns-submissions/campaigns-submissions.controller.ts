import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateCampaignsSubmissionsDto,
  FindAllCampaignSubmissionsDto,
  UpdateCampaignsSubmissionsDto,
} from '@aoap/aoap-data-layer';

import { CampaignsSubmissionsService } from './campaigns-submissions.service';

@ApiTags('Campaigns Submissions')
@Controller('campaigns-submissions')
export class CampaignsSubmissionsController {
  constructor(
    private readonly campaignsSubmissionsService: CampaignsSubmissionsService,
  ) {}

  @Get()
  async findAllCampaignsSubmissions(
    @Body() dto: FindAllCampaignSubmissionsDto,
  ) {
    return await this.campaignsSubmissionsService.findAllCampaignsSubmissions(
      dto,
    );
  }

  @Post()
  async createCampaignsSubmissions(dto: CreateCampaignsSubmissionsDto) {
    return await this.campaignsSubmissionsService.createCampaignsSubmissions(
      dto,
    );
  }

  @Put(':campaignSubmissionsId')
  async updateCampaignsSubmissions(
    @Param('campaignSubmissionsId') campaignSubmissionsId: string,
    @Body() dto: UpdateCampaignsSubmissionsDto,
  ) {
    return await this.campaignsSubmissionsService.updateCampaignsSubmissions(
      campaignSubmissionsId,
      dto,
    );
  }

  @Delete(':campaignSubmissionId')
  async deleteCampaignsSubmissions(
    @Param('campaignSubmissionsId') campaignSubmissionsId: string,
  ) {
    return await this.campaignsSubmissionsService.deleteCampaignsSubmissions(
      campaignSubmissionsId,
    );
  }
}
