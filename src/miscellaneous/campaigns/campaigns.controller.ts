import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  CreateCampaignsDto,
  FindAllCampaignsDto,
  UpdateCampaignsDto,
} from '@aoap/aoap-data-layer';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { CampaignsService } from './campaigns.service';
import { FilesInterceptor } from '@nestjs/platform-express';

@ApiTags('Campaigns')
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get(':campaignId/check')
  async checkCampaigns(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('campaignId') campaignId: string,
  ) {
    return await this.campaignsService.checkCampaigns(req, res, campaignId);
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

  @Post('/upload/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async uploadImages(@UploadedFiles() files: Express.Multer.File[]) {
    return await this.campaignsService.uploadImages(files);
  }
}
