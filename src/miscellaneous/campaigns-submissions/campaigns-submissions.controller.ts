import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateCampaignsSubmissionsDto,
  FindAllCampaignSubmissionsDto,
  UpdateCampaignsSubmissionsDto,
} from '@aoap/aoap-data-layer';

import { CampaignsSubmissionsService } from './campaigns-submissions.service';
import { type Response } from 'express';

@ApiTags('Campaigns Submissions')
@Controller('campaigns/submissions')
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
  async createCampaignsSubmissions(
    @Body() dto: CreateCampaignsSubmissionsDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return await this.campaignsSubmissionsService.createCampaignsSubmissions(
      dto,
      res,
    );
  }

  @Put(':campaignSubmissionsId')
  async updateCampaignsSubmissions(
    @Param('campaignSubmissionsId') campaignSubmissionsId: string,
    @Body() dto: UpdateCampaignsSubmissionsDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return await this.campaignsSubmissionsService.updateCampaignsSubmissions(
      campaignSubmissionsId,
      dto,
      res,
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
