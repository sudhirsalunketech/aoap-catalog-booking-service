import {
  CampaignsSubmissionsRepo,
  CreateCampaignsSubmissionsDto,
  FindAllCampaignSubmissionsDto,
  UpdateCampaignsSubmissionsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { Response } from 'express';

@Injectable()
export class CampaignsSubmissionsService {
  private readonly context = CampaignsSubmissionsService.name;

  constructor(
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async findAllCampaignsSubmissions(dto: FindAllCampaignSubmissionsDto) {
    this.logger.log('Fetching campaigns...', this.context, dto);

    const result =
      await this.campaignsSubmissionsRepo.findAllCampaignsSubmissions(dto);
    const data = result.data || [];
    const total = result.total || 0;

    this.logger.log('Fetched campaigns successfully', this.context, {
      dataCount: data.length,
      total,
    });

    return {
      success: true,
      message: 'Fetched campaigns successfully',
      data,
      total,
    };
  }

  async createCampaignsSubmissions(
    dto: CreateCampaignsSubmissionsDto,
    res: Response,
  ) {
    this.logger.log('Creating campaigns...', this.context, dto);

    const result =
      await this.campaignsSubmissionsRepo.createCampaignsSubmissions(dto);

    this.logger.log('Created campaign successfully', this.context, {
      result,
    });

    this.setCampaignsSessionsCookie(res, result.campaignSubmissionId);

    return {
      success: true,
      message: 'Created campaign successfully',
      data: result,
    };
  }

  async updateCampaignsSubmissions(
    campaignSubmissionsId: string,
    dto: UpdateCampaignsSubmissionsDto,
    res: Response,
  ) {
    this.logger.log('Updating campaigns...', this.context, {
      campaignSubmissionsId,
      dto,
    });

    const result =
      await this.campaignsSubmissionsRepo.updateCampaignsSubmissions(
        campaignSubmissionsId,
        dto,
      );

    this.logger.log('Updated campaign successfully', this.context, {
      result,
    });

    this.setCampaignsSessionsCookie(res, result.campaignSubmissionId);

    return {
      success: true,
      message: 'Updated campaign successfully',
      data: result,
    };
  }

  async deleteCampaignsSubmissions(campaignSubmissionsId: string) {
    this.logger.log('Deleting campaigns...', this.context, {
      campaignSubmissionsId,
    });

    const result =
      await this.campaignsSubmissionsRepo.deleteCampaignsSubmissions(
        campaignSubmissionsId,
      );

    this.logger.log('Deleted campaign successfully', this.context, {
      result,
    });

    return {
      success: true,
      message: 'Deleted campaign successfully',
      data: result,
    };
  }

  // ========== Helpers functions ==========

  setCampaignsSessionsCookie(res: Response, campaignSubmissionId: string) {
    // Set session token as cookie (30 days expiry, same as cart expiration)
    res.cookie('campaignSubmissionId', campaignSubmissionId, {
      httpOnly: true, // Prevents XSS attacks
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // Prevents CSRF attacks
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days (matches cart expiration)
      path: '/', // Available for all routes
    });
  }
}
