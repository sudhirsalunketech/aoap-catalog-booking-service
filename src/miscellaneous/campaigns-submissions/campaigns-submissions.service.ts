import {
  CampaignsRepo,
  CampaignsSubmissionsRepo,
  CreateCampaignsSubmissionsDto,
  CreateOrUpdateCampaignsSubmissionsDto,
  FindAllCampaignSubmissionsDto,
  UpdateCampaignsSubmissionsDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CampaignsSubmissionsEmailNotificationService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-email-notification.service';
import { CampaignsSubmissionsGhlSyncService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-ghl-sync.service';
import { CampaignsSubmissionsSlackNotificationService } from '@/miscellaneous/campaigns-submissions/campaigns-submissions-slack-notification.service';
import { CAMPAIGN_COOKIE_KEY } from '../constants';

@Injectable()
export class CampaignsSubmissionsService {
  private readonly context = CampaignsSubmissionsService.name;

  constructor(
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
    private readonly campaignsRepo: CampaignsRepo,
    private readonly logger: WinstonLogger,
    private readonly campaignsSubmissionsGhlSyncService: CampaignsSubmissionsGhlSyncService,
    private readonly campaignsSubmissionsSlackNotificationService: CampaignsSubmissionsSlackNotificationService,
    private readonly campaignsSubmissionsEmailNotificationService: CampaignsSubmissionsEmailNotificationService,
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

  async createOrUpdateCampaignsSubmissions(
    dto: CreateOrUpdateCampaignsSubmissionsDto,
    req: Request,
    res: Response,
  ) {
    const cookieSubmissionIds: string[] | undefined =
      req.cookies[CAMPAIGN_COOKIE_KEY];
    if (cookieSubmissionIds) {
      // Now get the valid submission ids
      const submissionIds: string[] = [];
      for (const submissionId of cookieSubmissionIds) {
        if (Number.isInteger(Number(submissionId))) {
          submissionIds.push(submissionId);
        }
      }

      // Check if the submission ids is present
      if (!submissionIds || (submissionIds && submissionIds?.length <= 0)) {
        return await this.createCampaignsSubmissions(
          {
            campaignId: dto.campaignId,
            email: dto.email,
            phoneNo: dto.phoneNo,
            currentStepId: dto.currentStepId,
            smsConsent: dto.smsConsent,
          },
          req,
          res,
        );
      }

      this.logger.log('Campaign submission ids: ', this.context, {
        submissionIds,
      });

      // Get all the submissions for that campaignId
      const result =
        await this.campaignsSubmissionsRepo.findAllCampaignsSubmissions({
          campaignIds: [dto.campaignId],
          campaignSubmissionIds: submissionIds,
        });

      const submissions = result.data || [];

      const existingSubmission = submissions.find(
        (submission) => submission.campaignId === dto.campaignId,
      );

      if (existingSubmission) {
        return await this.updateCampaignsSubmissions(
          existingSubmission.campaignSubmissionId,
          {
            email: dto.email,
            phoneNo: dto.phoneNo,
            smsConsent: dto.smsConsent,
            currentStepId: dto.currentStepId,
            isEmailSync: dto.isEmailSync,
            isPhoneSync: dto.isPhoneSync,
            isActive: dto.isActive,
          },
          req,
          res,
        );
      } else {
        return await this.createCampaignsSubmissions(
          {
            campaignId: dto.campaignId,
            email: dto.email,
            phoneNo: dto.phoneNo,
            currentStepId: dto.currentStepId,
            smsConsent: dto.smsConsent,
          },
          req,
          res,
        );
      }
    }

    //create new submission
    return await this.createCampaignsSubmissions(
      {
        campaignId: dto.campaignId,
        email: dto.email,
        phoneNo: dto.phoneNo,
        currentStepId: dto.currentStepId,
        smsConsent: dto.smsConsent,
      },
      req,
      res,
    );
  }

  async createCampaignsSubmissions(
    dto: CreateCampaignsSubmissionsDto,
    req: Request,
    res: Response,
  ) {
    this.logger.log('Creating campaigns...', this.context, dto);

    const result =
      await this.campaignsSubmissionsRepo.createCampaignsSubmissions(dto);

    this.logger.log('Created campaign successfully', this.context, {
      result,
    });

    const campaign = await this.campaignsRepo.findOneCampaignById(
      dto.campaignId,
    );

    this.setCampaignsSessionsCookie(
      req,
      res,
      result.campaignSubmissionId,
      campaign?.dismissResurfaceDays,
    );

    if (dto.email) {
      this.campaignsSubmissionsGhlSyncService.scheduleSync(
        {
          campaignSubmissionId: result.campaignSubmissionId,
          campaignId: result.campaignId ?? dto.campaignId,
          email: result.email ?? dto.email,
          phoneNo: result.phoneNo,
          smsConsent: result.smsConsent,
        },
        'email',
      );
    }

    this.campaignsSubmissionsSlackNotificationService.scheduleNotification({
      campaignSubmissionId: String(result.campaignSubmissionId),
      campaignId: String(result.campaignId ?? dto.campaignId),
      email: result.email ?? dto.email,
      phoneNo: result.phoneNo ?? dto.phoneNo,
    });

    this.campaignsSubmissionsEmailNotificationService.scheduleNotification({
      campaignSubmissionId: String(result.campaignSubmissionId),
      campaignId: String(result.campaignId ?? dto.campaignId),
      email: result.email ?? dto.email,
      phoneNo: result.phoneNo ?? dto.phoneNo,
      sendGuestEmail: Boolean(dto.email),
    });

    return {
      success: true,
      message: 'Created campaign successfully',
      data: result,
    };
  }

  async updateCampaignsSubmissions(
    campaignSubmissionsId: string,
    dto: UpdateCampaignsSubmissionsDto,
    req: Request,
    res: Response,
  ) {
    this.logger.log('Updating campaigns...', this.context, {
      campaignSubmissionsId,
      dto,
    });

    const existing =
      await this.campaignsSubmissionsRepo.findOneCampaignsSubmissions(
        campaignSubmissionsId,
      );

    const result =
      await this.campaignsSubmissionsRepo.updateCampaignsSubmissions(
        campaignSubmissionsId,
        dto,
      );

    this.logger.log('Updated campaign successfully', this.context, {
      result,
    });

    this.setCampaignsSessionsCookie(req, res, result.campaignSubmissionId);

    if (dto.phoneNo) {
      this.campaignsSubmissionsGhlSyncService.scheduleSync(
        {
          campaignSubmissionId: result.campaignSubmissionId,
          campaignId: result.campaignId ?? existing.campaignId,
          email: result.email ?? existing.email ?? '',
          phoneNo: result.phoneNo ?? dto.phoneNo,
          smsConsent: result.smsConsent,
        },
        'phone',
      );
    } else if (dto.email) {
      this.campaignsSubmissionsGhlSyncService.scheduleSync(
        {
          campaignSubmissionId: result.campaignSubmissionId,
          campaignId: result.campaignId ?? existing.campaignId,
          email: result.email ?? dto.email ?? '',
          phoneNo: result.phoneNo,
          smsConsent: result.smsConsent,
        },
        'email',
      );
    }

    this.campaignsSubmissionsSlackNotificationService.scheduleNotification({
      campaignSubmissionId: String(result.campaignSubmissionId),
      campaignId: String(result.campaignId ?? existing.campaignId),
      email: result.email ?? existing.email ?? dto.email,
      phoneNo: result.phoneNo ?? existing.phoneNo ?? dto.phoneNo,
    });

    this.campaignsSubmissionsEmailNotificationService.scheduleNotification({
      campaignSubmissionId: String(result.campaignSubmissionId),
      campaignId: String(result.campaignId ?? existing.campaignId),
      email: result.email ?? existing.email ?? dto.email,
      phoneNo: result.phoneNo ?? existing.phoneNo ?? dto.phoneNo,
      sendGuestEmail: Boolean(dto.email),
    });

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

  setCampaignsSessionsCookie(
    req: Request,
    res: Response,
    newCampaignSubmissionId: string,
    dismissResurfaceDays?: number,
  ) {
    const campaignSubmissionIds = req.cookies[CAMPAIGN_COOKIE_KEY] || [];

    const updatedCampaignSubmissionIds = new Set(campaignSubmissionIds);
    updatedCampaignSubmissionIds.add(newCampaignSubmissionId);

    // Set session token as cookie (30 days expiry, same as cart expiration)
    res.cookie(CAMPAIGN_COOKIE_KEY, Array.from(updatedCampaignSubmissionIds), {
      httpOnly: true, // Prevents XSS attacks
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // Prevents CSRF attacks
      maxAge: (dismissResurfaceDays || 30) * 24 * 60 * 60 * 1000, // 30 days (matches cart expiration)
      path: '/', // Available for all routes
    });
  }
}
