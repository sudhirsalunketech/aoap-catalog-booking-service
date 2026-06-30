import {
  AREA_OF_EXPERTISE_OPTIONS,
  CareerApplicationRepo,
  ExportRepo,
  ExportRequestDto,
  FilterCareerApplicationDto,
  PrepareExportOptions,
  SubmitCareerApplicationDto,
  WinstonLogger,
  NotificationSendTypeEnum,
} from '@aoap/aoap-data-layer';
import { FormNotificationConfigService } from '@/common/form-notification/form-notification-config.service';
import { careerConfig } from '@/config/config';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class CareerService {
  private readonly context = CareerService.name;
  private readonly notificationServiceUrl: string;
  private readonly connectorServiceUrl: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
    private readonly careerRepo: CareerApplicationRepo,
    private readonly exportService: ExportRepo,
    private readonly formNotificationConfig: FormNotificationConfigService,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') ||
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

    // Send acknowledgement email to candidate in background (fire and forget)
    this.sendClientNotification(dto).catch((error) => {
      this.logger.error(
        'Failed to send career application acknowledgement email to candidate',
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
   * Uses NOTIFICATION_URL (default from config: e.g. http://localhost:9595).
   */
  private async sendAdminNotification(
    dto: SubmitCareerApplicationDto,
  ): Promise<void> {
    const adminEmail =
      await this.formNotificationConfig.getAdminEmail('career');
    if (!adminEmail) {
      this.logger.warn(
        'Career form admin email not configured; skipping admin notification',
        this.context,
        { email: dto.email },
      );
      this.logDirectEmail(dto, '');
      return;
    }

    const bcc = await this.formNotificationConfig.getBcc();

    if (this.notificationServiceUrl) {
      try {
        const html = this.buildEmailContent(dto);
        const subject = `New Career Application: ${dto.firstName} ${dto.lastName}`;

        const safeName = [dto.firstName, dto.lastName]
          .join('_')
          .replace(/[^a-zA-Z0-9_-]/g, '_');
        const resumeAttachment = dto.resumeUrl
          ? [
              {
                filename: `Resume_${safeName}.pdf`,
                url: dto.resumeUrl,
                contentType: 'application/pdf',
              },
            ]
          : undefined;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            bcc,
            type: 'EMAIL',
            subject,
            content: html,
            attachments: resumeAttachment,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phone: `${dto.phoneCountryCode} ${dto.phoneNumber}`,
              currentLocation: dto.currentLocation,
              areaOfExpertise: dto.areaOfExpertise,
              totalExperienceYears: String(dto.totalExperienceYears),
            },
            withGeneralTemplate: true,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          },
        );

        this.logger.log(
          'Career application admin email sent via notification service',
          this.context,
          { adminEmail },
        );
        return;
      } catch (error: any) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [adminEmail],
              type: 'EMAIL',
              subject: `New Career Application: ${dto.firstName} ${dto.lastName}`,
              hasContent: !!this.buildEmailContent(dto),
            },
          },
        );
        this.logDirectEmail(dto, adminEmail);
        return;
      }
    }

    this.logDirectEmail(dto, adminEmail);
  }

  /**
   * Send acknowledgement email to the candidate who submitted the career application
   */
  private async sendClientNotification(
    dto: SubmitCareerApplicationDto,
  ): Promise<void> {
    if (!dto.email) {
      this.logger.warn(
        'Skipping career client acknowledgement email - no email provided',
        this.context,
      );
      return;
    }

    if (!this.notificationServiceUrl) {
      this.logger.warn(
        'Notification service URL not configured; skipping career client acknowledgement email',
        this.context,
      );
      return;
    }

    try {
      const html = this.buildClientAcknowledgementEmail(dto);
      const subject = 'We have received your career application';

      await axios.post(
        `${this.notificationServiceUrl}/api/notification/send`,
        {
          to: [dto.email],
          type: 'EMAIL',
          subject,
          content: html,
          keywords: {
            firstName: dto.firstName,
            lastName: dto.lastName,
            email: dto.email,
          },
          withGeneralTemplate: true,
          sendNotificationTo: NotificationSendTypeEnum.CLIENT,
        },
        {
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' },
        },
      );

      this.logger.log(
        'Career application client acknowledgement email sent successfully',
        this.context,
        { clientEmail: dto.email, subject },
      );
    } catch (error: any) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorResponse = error?.response?.data || error?.response || null;
      const errorStatus = error?.response?.status || 'N/A';

      this.logger.error(
        'Failed to send career client acknowledgement via notification service',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          clientEmail: dto.email,
          notificationServiceUrl: this.notificationServiceUrl,
          error: errorMessage,
          statusCode: errorStatus,
          errorResponse: errorResponse,
        },
      );
    }
  }

  /**
   * Build HTML email content for client acknowledgement.
   * This is intentionally simple and does not include the full form data table.
   */
  private buildClientAcknowledgementEmail(
    dto: SubmitCareerApplicationDto,
  ): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const firstName = dto.firstName || 'Candidate';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Thank you for your application</h2>
  </div>

  <!-- Content -->
  <div style="padding:30px; font-size:15px;">
    <p style="margin:0 0 15px 0;">Dear ${firstName},</p>

    <p style="margin:0 0 10px 0;">
      Thank you for submitting your career application through our website.
    </p>

    <p style="margin:0 0 10px 0;">
      We have received your details and our team will review your application shortly.
      If your profile matches our current requirements, we will contact you using the information you provided.
    </p>

    <p style="margin:0 0 20px 0;">
      If you have any urgent queries, please reach out to us through the official contact details listed on our website.
    </p>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated acknowledgement confirming we have received your career application.
      </p>
    </div>

  </div>

</div>
    `;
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
    currentLocation: string;
    areaOfExpertise: string;
    totalExperienceYears: number;
    skillsDescription: string;
    resumeUrl: string;
    privacyConsent: boolean;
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
      [submission.phoneCountryCode, submission.phoneNumber]
        .filter(Boolean)
        .join(' ') || submission.phoneNumber;
    const payload = {
      guestId: String(submission.applicationId),
      email: submission.email,
      mobile: mobile || undefined,
      isActive: true,
      source: 'Career Application',
      tags: ['aoap-portal', 'career_application_request'],
      // Career-specific custom fields expected by connector → GHL
      describe_your_skills: submission.skillsDescription,
      total_work_experience: String(submission.totalExperienceYears),
      area_of_expertise: submission.areaOfExpertise,
      terms_and_conditions_accepted: submission.privacyConsent ? 'Yes' : 'No',
      // Resume URL sent so connector can map it into GHL custom field
      resume_url: submission.resumeUrl,
      profile: {
        firstName: submission.firstName,
        lastName: submission.lastName,
        // Map "Current Location" from career application to GHL contact city
        city: submission.currentLocation,
      },
    };

    this.logger.log('Career connector payload (before POST)', this.context, {
      applicationId: submission.applicationId,
      connectorUrl: url,
      payload,
    });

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
  private logDirectEmail(
    dto: SubmitCareerApplicationDto,
    adminEmail: string,
  ): void {
    const html = this.buildEmailContent(dto);
    this.logger.log(
      'Career application email (direct fallback)',
      this.context,
      {
        to: adminEmail,
        subject: `New Career Application: ${dto.firstName} ${dto.lastName}`,
        content: html,
      },
    );
  }

  /**
   * Build HTML email content for admin notification (same structure as contact.service buildEmailContent)
   */
  private buildEmailContent(dto: SubmitCareerApplicationDto): string {
    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <!-- Header -->
  <div style="background-color:#F5A623; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">New Career Application Received</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.9;">
      You have received a new career application from your website.
    </p>
  </div>

  <!-- Content -->
  <div style="padding:30px;">

    <table style="width:100%; border-collapse:collapse; margin:0;">
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;">
          First Name:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>${dto.firstName}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Last Name:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <strong>${dto.lastName}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Email:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          <a href="mailto:${dto.email}" style="color:#007bff; text-decoration:none;">${dto.email}</a>
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Phone:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.phoneCountryCode} ${dto.phoneNumber}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Current Location:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.currentLocation}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Area of Expertise:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.areaOfExpertise}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Total Work Experience (Years):
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.totalExperienceYears}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Describe Your Skills:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529; white-space:pre-wrap; word-wrap:break-word;">
          ${dto.skillsDescription.replace(/\n/g, '<br>')}
        </td>
      </tr>
      <tr>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057;">
          Privacy Consent:
        </td>
        <td style="padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;">
          ${dto.privacyConsent ? 'Yes' : 'No'}
        </td>
      </tr>
    </table>

    <!-- Footer -->
    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0;">Submitted at: ${submissionDate}</p>
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated notification. Please review the application using the provided details.
      </p>
    </div>

  </div>

</div>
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
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'career_applications_export',
      title: 'Career Applications Export Report',
    };
  }

  async export(
    query: FilterCareerApplicationDto,
    body: ExportRequestDto,
  ): Promise<{
    contentType: string;
    filename: string;
    payload: Buffer | string;
  }> {
    const opts = this.getCareerExportProfile();
    const result = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.careerRepo.findWithFilters(query),
    });
    return {
      contentType: result.contentType,
      filename: result.filename,
      payload: result.payload,
    };
  }
}
