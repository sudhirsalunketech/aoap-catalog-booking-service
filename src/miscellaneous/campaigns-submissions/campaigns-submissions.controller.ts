import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  FindAllCampaignSubmissionsDto,
  CreateOrUpdateCampaignsSubmissionsDto,
  UpdateCampaignsSubmissionsDto,
} from '@aoap/aoap-data-layer';
import type { Request, Response } from 'express';

import { CampaignsSubmissionsService } from './campaigns-submissions.service';

@ApiTags('Campaigns Submissions')
@Controller('campaigns/submissions')
export class CampaignsSubmissionsController {
  constructor(
    private readonly campaignsSubmissionsService: CampaignsSubmissionsService,
  ) {}

  @Get()
  async findAllCampaignsSubmissions(
    @Query() dto: FindAllCampaignSubmissionsDto,
  ) {
    return await this.campaignsSubmissionsService.findAllCampaignsSubmissions(
      dto,
    );
  }

  @Post()
  async createOrUpdateCampaignSubmissions(
    @Body() dto: CreateOrUpdateCampaignsSubmissionsDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return await this.campaignsSubmissionsService.createOrUpdateCampaignsSubmissions(
      dto,
      req,
      res,
    );
  }

  @Patch(':campaignSubmissionId')
  async updateCampaignSubmissions(
    @Param('campaignSubmissionId') campaignSubmissionId: string,
    @Body() dto: UpdateCampaignsSubmissionsDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return await this.campaignsSubmissionsService.updateCampaignsSubmissions(
      campaignSubmissionId,
      dto,
      req,
      res,
    );
  }

  @Delete(':campaignSubmissionId')
  async deleteCampaignsSubmissions(
    @Param('campaignSubmissionId') campaignSubmissionId: string,
  ) {
    return await this.campaignsSubmissionsService.deleteCampaignsSubmissions(
      campaignSubmissionId,
    );
  }
}
