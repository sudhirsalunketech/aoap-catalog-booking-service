import {
  CampaignsRepo,
  CampaignsSubmissionsRepo,
  CreateCampaignsDto,
  FindAllCampaignsDto,
  S3Service,
  UpdateCampaignsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

import { CAMPAIGN_COOKIE_KEY } from '../constants';

@Injectable()
export class CampaignsService {
  private readonly context = CampaignsService.name;

  constructor(
    private readonly campaignsRepo: CampaignsRepo,
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
    private readonly s3Service: S3Service,
    private readonly logger: WinstonLogger,
  ) {}

  async checkCampaigns(req: Request, res: Response, campaignId: string) {
    // Get submissions ids from cookie
    const cookieSubmissionIds: string[] | undefined =
      req.cookies[CAMPAIGN_COOKIE_KEY];
    if (!cookieSubmissionIds) {
      res.clearCookie(CAMPAIGN_COOKIE_KEY);
      throw new UnauthorizedException('Invalid campaign session');
    }

    // Now get the valid submission ids
    const submissionIds: string[] = [];
    for (const submissionId of cookieSubmissionIds) {
      if (Number.isInteger(Number(submissionId))) {
        submissionIds.push(submissionId);
      }
    }

    this.logger.log('Campaign submission ids: ', this.context, {
      totalSubmissions: submissionIds.length,
    });

    // Check if the submission ids is present
    if (!submissionIds || (submissionIds && submissionIds?.length <= 0)) {
      res.clearCookie(CAMPAIGN_COOKIE_KEY);
      throw new UnauthorizedException('Invalid campaign session');
    }

    // Get all the submissions for that campaignId
    const result =
      await this.campaignsSubmissionsRepo.findAllCampaignsSubmissions({
        campaignIds: [campaignId],
        campaignSubmissionIds: submissionIds,
      });

    const submissions = result.data || [];

    this.logger.log('Campaign submission: ', this.context, {
      totalSubmissions: submissions.length,
    });

    if (submissions && submissions.length == 0) {
      res.clearCookie(CAMPAIGN_COOKIE_KEY);
      throw new UnauthorizedException('Invalid campaign submission cookie');
    }

    const isValidSubmission = submissions.find(
      (submission) => submission.campaignId === campaignId,
    );

    if (!isValidSubmission) {
      throw new BadRequestException(
        `Campaign id ${campaignId} response is not submitted`,
      );
    }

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

  async uploadImages(files: Express.Multer.File[]) {
    this.logger.log('Attempting to upload images...', this.context, {
      fileCount: files?.length,
    });

    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > -1) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 0];
        const uniqueKey = `public/campaigns/${uuidv4()}.${fileExtension}`;

        this.logger.log(
          'Attempting to upload the image file...',
          this.context,
          { file: uniqueKey },
        );
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded the image file successfully', this.context, {
          file: fileUrl,
        });

        uploadedUrls.push(fileUrl);
      }
    }

    this.logger.log('Images uploaded successfully', this.context, {
      uploadedUrls,
    });

    return {
      success: true,
      message: 'Campaigns uploaded successfully',
      uploadedUrls,
    };
  }
}
