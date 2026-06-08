import { CampaignsSubmissionsRepo, WinstonLogger } from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Injectable()
export class CampaignsCookieGuard implements CanActivate {
  private readonly context = CampaignsCookieGuard.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly campaignsSubmissionsRepo: CampaignsSubmissionsRepo,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const submissionId = request.cookies['campaignSubmissionId'] as string;

    this.logger.log('Campaign submission id: ', this.context, {
      submissionId,
    });

    if (!submissionId) {
      throw new UnauthorizedException('Invalid campaign session');
    }

    if (!Number.isInteger(Number(submissionId))) {
      response.clearCookie('campaignSubmissionId');
      throw new BadRequestException('Invalid campaign session id');
    }

    const submission =
      await this.campaignsSubmissionsRepo.findOneCampaignsSubmissions(
        submissionId,
      );

    this.logger.log('Campaign submission', this.context, {
      submission,
    });

    if (!submission) {
      response.clearCookie('campaignSubmissionId');
      throw new UnauthorizedException('Invalid campaign submission cookie');
    }

    return true;
  }
}
