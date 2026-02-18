import {
  AREA_OF_EXPERTISE_OPTIONS,
  CareerApplicationRepo,
  ExportRepo,
  ExportRequestDto,
  FilterCareerApplicationDto,
  PrepareExportOptions,
  SubmitCareerApplicationDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { careerConfig } from '@/config/config';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class CareerService {
  private readonly context = CareerService.name;
  private readonly adminEmail: string;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly careerRepo: CareerApplicationRepo,
    private readonly exportService: ExportRepo,
  ) {
    this.adminEmail =
      this.configService.get<string>('CAREER_ADMIN_EMAIL') ||
      this.configService.get<string>('ADMIN_EMAIL') ||
      careerConfig.adminEmail;
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_SERVICE_URL') ||
      careerConfig.notificationServiceUrl;
    this.connectorServiceUrl =
      this.configService.get<string>('CONNECTOR_URL') ||
      careerConfig.connectorServiceUrl;
  }

  async submitApplication(dto: SubmitCareerApplicationDto) {
    this.logger.log('Submitting career application...', this.context, {
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
      areaOfExpertise: dto.areaOfExpertise,
    });

    const entity = await this.careerRepo.submitApplication(dto);

    this.sendAdminNotification(dto).catch((error) => {
      this.logger.error(
        'Failed to send career application admin email',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { application: dto },
      );
    });

    this.syncCareerToConnector(entity).catch((error) => {
      this.logger.error(
        'Career application connector sync failed (is_sync not updated)',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { applicationId: entity.applicationId, email: entity.email },
      );
    });

    return {
      success: true,
      message:
        'Your application has been submitted successfully. Our team will review it shortly.',
      applicationId: entity.applicationId,
      submittedAt: entity.createdAt.toISOString(),
    };
  }

  listApplications(filter: FilterCareerApplicationDto) {
    return this.careerRepo.findWithFilters(filter);
  }

  getApplication(applicationId: string) {
    return this.careerRepo.findById(applicationId);
  }

  /** Returns hardcoded dropdown values for Area of Expertise (not from sub_category). */
  getAreasOfExpertise(): string[] {
    return [...AREA_OF_EXPERTISE_OPTIONS];
  }

  /**
   * Send email notification to admin via notification service (same as concern / expert-advice).
   * Uses NOTIFICATION_SERVICE_URL (default from config: e.g. http://localhost:9595).
   */
  private async sendAdminNotification(
    dto: SubmitCareerApplicationDto,
  ): Promise<void> {
    if (this.notificationServiceUrl) {
      try {
        const html = this.buildEmailContent(dto);
        const subject = `New Career Application: ${dto.firstName} ${dto.lastName}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
            type: 'EMAIL',
            subject,
            content: html,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phone: `${dto.phoneCountryCode} ${dto.phoneNumber}`,
              currentLocation: dto.currentLocation,
              areaOfExpertise: dto.areaOfExpertise,
              totalExperienceYears: String(dto.totalExperienceYears),
            },
          },
          {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          },
        );

        this.logger.log(
          'Career application admin email sent via notification service',
          this.context,
          { adminEmail: this.adminEmail },
        );
        return;
      } catch (error: any) {
        this.logger.error(
          'Failed to send notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail: this.adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: error?.message ?? String(error),
            statusCode: error?.response?.status,
          },
        );
        this.logDirectEmail(dto);
        return;
      }
    }

    this.logDirectEmail(dto);
  }

  /**
   * Sync career application to connector service (GoHighLevel). Called in background after successful save.
   * On success: updates career_applications is_sync = true. On failure: logs only, does not update is_sync.
   */
  private async syncCareerToConnector(submission: {
    applicationId: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneCountryCode: string;
    phoneNumber: string;
  }): Promise<void> {
    if (!this.connectorServiceUrl) {
      this.logger.warn(
        'Connector service URL not configured; skipping career application sync',
        this.context,
        { applicationId: submission.applicationId },
      );
      return;
    }

    const url = `${this.connectorServiceUrl}/api/sync/ghl/guest`;
    const mobile =
      [submission.phoneCountryCode, submission.phoneNumber].filter(Boolean).join(' ') ||
      submission.phoneNumber;
    const payload = {
      guestId: String(submission.applicationId),
      email: submission.email,
      mobile: mobile || undefined,
      isActive: true,
      source: 'Career Application',
      tags: ['career-application'],
      profile: {
        firstName: submission.firstName,
        lastName: submission.lastName,
      },
    };

    try {
      const response = await axios.post(url, payload, {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' },
      });

      const statusOk = response?.status >= 200 && response?.status < 300;
      const bodySuccess = response?.data?.success === true;
      if (statusOk && bodySuccess) {
        await this.careerRepo.updateIsSync(submission.applicationId);
        this.logger.log(
          'Career application synced to connector successfully; is_sync set to true',
          this.context,
          { applicationId: submission.applicationId },
        );
      } else {
        this.logger.warn(
          'Connector career sync not successful; is_sync not updated',
          this.context,
          {
            applicationId: submission.applicationId,
            status: response?.status,
            success: response?.data?.success,
            message: response?.data?.message,
          },
        );
      }
    } catch (error: any) {
      const status = error?.response?.status;
      const statusText = error?.response?.statusText;
      const responseData = error?.response?.data;
      const message = error?.message || String(error);

      this.logger.error(
        'Career application connector sync failed; is_sync not updated',
        error instanceof Error ? error.stack : message,
        this.context,
        {
          applicationId: submission.applicationId,
          email: submission.email,
          url,
          status,
          statusText,
          responseData,
          errorMessage: message,
        },
      );
      throw error;
    }
  }

  /** Fallback: log email content when notification service is not configured or failed. */
  private logDirectEmail(dto: SubmitCareerApplicationDto): void {
    const html = this.buildEmailContent(dto);
    this.logger.log('Career application email (direct fallback)', this.context, {
      to: this.adminEmail,
      subject: `New Career Application: ${dto.firstName} ${dto.lastName}`,
      content: html,
    });
  }

  private buildEmailContent(dto: SubmitCareerApplicationDto): string {
    const submittedAt = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <style>
            body { font-family: Arial, sans-serif; background:#f4f4f4; margin:0; padding:0; }
            .container { max-width:700px; margin:20px auto; background:#fff; border-radius:8px;
                         box-shadow:0 2px 4px rgba(0,0,0,0.1); overflow:hidden; }
            .header { background:#343a40; color:#fff; padding:20px; text-align:center; }
            .content { padding:24px 28px; }
            table { width:100%; border-collapse:collapse; }
            td { padding:10px 12px; border:1px solid #dee2e6; vertical-align:top; }
            .label { background:#f8f9fa; font-weight:bold; width:210px; }
            .footer { margin-top:16px; font-size:12px; color:#6c757d; text-align:center; }
            pre { margin:0; white-space:pre-wrap; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Career Application Received</h2>
            </div>
            <div class="content">
              <table>
                <tr><td class="label">Name</td><td>${dto.firstName} ${dto.lastName}</td></tr>
                <tr><td class="label">Email</td><td><a href="mailto:${dto.email}">${dto.email}</a></td></tr>
                <tr><td class="label">Phone</td><td>${dto.phoneCountryCode} ${dto.phoneNumber}</td></tr>
                <tr><td class="label">Current Location</td><td>${dto.currentLocation}</td></tr>
                <tr><td class="label">Area of Expertise</td><td>${dto.areaOfExpertise}</td></tr>
                <tr><td class="label">Total Work Experience (Years)</td><td>${dto.totalExperienceYears}</td></tr>
                <tr><td class="label">Describe Your Skills</td><td><pre>${dto.skillsDescription}</pre></td></tr>
                <tr><td class="label">Resume URL</td><td><a href="${dto.resumeUrl}">${dto.resumeUrl}</a></td></tr>
                <tr><td class="label">Privacy Consent</td><td>${dto.privacyConsent ? 'Yes' : 'No'}</td></tr>
              </table>
              <div class="footer">Submitted at: ${submittedAt}</div>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  public getCareerExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: [],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToTrueFalse: true,
      includeOnly: [],
      filePrefix: 'career_applications_export',
      title: 'Career Applications Export Report',
    };
  }

  async export(
    query: FilterCareerApplicationDto,
    body: ExportRequestDto,
  ): Promise<{ contentType: string; filename: string; payload: Buffer | string }> {
    const opts = this.getCareerExportProfile();
    const result = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.careerRepo.findWithFilters(query),
    });
    return {
      contentType: result.contentType,
      filename: result.filename,
      payload: result.payload,
    };
  }
}

