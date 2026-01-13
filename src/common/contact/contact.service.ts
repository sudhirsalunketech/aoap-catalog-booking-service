import {
  SubmitContactDto,
  SubmitContactResponseDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { concernConfig } from '@/config/config';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class ContactService {
  private readonly context = ContactService.name;
  private readonly adminEmail: string;
  private readonly notificationServiceUrl: string;
  private readonly contactLogFile: string;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly configService: ConfigService,
  ) {
    // Get admin email from config (env variable or default)
    this.adminEmail =
      this.configService.get<string>('CONCERN_ADMIN_EMAIL') ||
      concernConfig.adminEmail;
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_SERVICE_URL') ||
      concernConfig.notificationServiceUrl;
    
    // Set up log file path for contact form submissions
    const logsDir = path.join(process.cwd(), 'logs', 'contact');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    this.contactLogFile = path.join(logsDir, 'contact-submissions.json');
  }

  async submitContact(
    dto: SubmitContactDto,
  ): Promise<SubmitContactResponseDto> {
    this.logger.log('Processing contact form submission...', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phoneNo: dto.phoneNo,
    });

    // Create submission record
    const submission = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      firstName: dto.firstName,
      lastName: dto.lastName,
      phoneNo: dto.phoneNo,
      email: dto.email,
      message: dto.message,
      smsConsent: dto.smsConsent || false,
      privacyConsent: dto.privacyConsent,
    };

    // Log all the data with key points
    const logData = {
      timestamp: submission.timestamp,
      keyPoints: {
        name: `${dto.firstName} ${dto.lastName}`,
        email: dto.email,
        phoneNo: dto.phoneNo,
      },
      fullData: submission,
    };

    this.logger.log('Contact form submission data logged', this.context, logData);

    // Store submission in JSON log file
    this.storeSubmission(submission);

    const response: SubmitContactResponseDto = {
      success: true,
      message:
        'Thank you for contacting us! We will get back to you soon.',
      submittedAt: submission.timestamp,
    };

    this.logger.log('Contact form submission processed successfully', this.context, {
      submittedAt: response.submittedAt,
      submissionId: submission.id,
    });

    // Send email notification to admin in background (fire and forget)
    this.sendAdminNotification(dto).catch((error) => {
      // Log error but don't fail the request
      this.logger.error(
        'Failed to send admin notification email',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { contact: dto },
      );
    });

    return response;
  }

  /**
   * Store submission in JSON log file
   */
  private storeSubmission(submission: any): void {
    try {
      let submissions: any[] = [];
      
      // Read existing submissions if file exists
      if (fs.existsSync(this.contactLogFile)) {
        const fileContent = fs.readFileSync(this.contactLogFile, 'utf-8');
        if (fileContent.trim()) {
          submissions = JSON.parse(fileContent);
        }
      }
      
      // Add new submission
      submissions.push(submission);
      
      // Write back to file
      fs.writeFileSync(
        this.contactLogFile,
        JSON.stringify(submissions, null, 2),
        'utf-8',
      );
      
      this.logger.log('Contact submission stored in log file', this.context, {
        submissionId: submission.id,
        logFile: this.contactLogFile,
      });
    } catch (error) {
      this.logger.error(
        'Failed to store contact submission in log file',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { submission },
      );
    }
  }

  /**
   * Get all contact form submissions (admin only)
   */
  getAllSubmissions(): any[] {
    try {
      if (!fs.existsSync(this.contactLogFile)) {
        return [];
      }
      
      const fileContent = fs.readFileSync(this.contactLogFile, 'utf-8');
      if (!fileContent.trim()) {
        return [];
      }
      
      const submissions = JSON.parse(fileContent);
      // Return in reverse order (newest first)
      return submissions.reverse();
    } catch (error) {
      this.logger.error(
        'Failed to read contact submissions from log file',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      return [];
    }
  }

  /**
   * Send email notification to admin in background
   * This runs asynchronously and doesn't block the response
   */
  private async sendAdminNotification(dto: SubmitContactDto): Promise<void> {
    // Use notification service URL from config file
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildEmailContent(dto);
        const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
            type: 'EMAIL',
            subject: subject,
            content: emailContent,
            keywords: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              email: dto.email,
              phoneNo: dto.phoneNo,
            },
          },
          {
            timeout: 10000, // 10 second timeout
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        this.logger.log(
          'Admin notification email sent successfully',
          this.context,
          { adminEmail: this.adminEmail, subject },
        );
      } catch (error: any) {
        // Extract detailed error information
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';
        
        // If notification service fails, log the error with details
        this.logger.error(
          'Failed to send notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail: this.adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [this.adminEmail],
              type: 'EMAIL',
              subject: `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`,
              hasContent: !!this.buildEmailContent(dto),
            },
          },
        );
        // Fallback: log email content for manual sending
        this.logDirectEmail(dto);
      }
    } else {
      // Fallback: log email content for manual sending
      this.logDirectEmail(dto);
    }
  }

  /**
   * Fallback method to log email content (if notification service is not available)
   */
  private logDirectEmail(dto: SubmitContactDto): void {
    const emailContent = this.buildEmailContent(dto);
    const subject = `New Contact Form Submission from ${dto.firstName} ${dto.lastName}`;

    this.logger.log('Email notification (direct fallback)', this.context, {
      to: this.adminEmail,
      subject: subject,
      content: emailContent,
    });
  }

  /**
   * Build HTML email content for admin notification
   */
  private buildEmailContent(dto: SubmitContactDto): string {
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
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              line-height: 1.6; 
              color: #333; 
              margin: 0; 
              padding: 0; 
              background-color: #f4f4f4;
            }
            .container { 
              max-width: 700px; 
              margin: 20px auto; 
              background-color: #ffffff;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header { 
              background-color: #8B4513; 
              color: #ffffff;
              padding: 30px 20px; 
              text-align: center;
            }
            .header h2 {
              margin: 0;
              font-size: 24px;
              font-weight: 600;
            }
            .header p {
              margin: 10px 0 0 0;
              font-size: 14px;
              opacity: 0.9;
            }
            .content { 
              padding: 30px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0;
            }
            table td {
              padding: 15px;
              border: 1px solid #dee2e6;
              vertical-align: top;
            }
            .label-cell {
              background-color: #f8f9fa;
              font-weight: bold;
              color: #495057;
              width: 250px;
            }
            .value-cell {
              background-color: #ffffff;
              color: #212529;
            }
            .message-cell {
              background-color: #ffffff;
              color: #212529;
              white-space: pre-wrap;
              word-wrap: break-word;
            }
            .footer {
              margin-top: 20px;
              padding-top: 15px;
              border-top: 1px solid #dee2e6;
              color: #6c757d;
              font-size: 12px;
              text-align: center;
            }
            a {
              color: #007bff;
              text-decoration: none;
            }
            a:hover {
              text-decoration: underline;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>New Contact Form Submission</h2>
              <p>You have received a new contact form submission from your website.</p>
            </div>
            <div class="content">
              <table>
                <tr>
                  <td class="label-cell">First Name:</td>
                  <td class="value-cell"><strong>${dto.firstName}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Last Name:</td>
                  <td class="value-cell"><strong>${dto.lastName}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${dto.email}">${dto.email}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Phone Number:</td>
                  <td class="value-cell"><a href="tel:${dto.phoneNo}">${dto.phoneNo}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Message:</td>
                  <td class="message-cell">${dto.message.replace(/\n/g, '<br>')}</td>
                </tr>
                <tr>
                  <td class="label-cell">SMS Consent:</td>
                  <td class="value-cell">${dto.smsConsent ? 'Yes' : 'No'}</td>
                </tr>
                <tr>
                  <td class="label-cell">Privacy Policy Consent:</td>
                  <td class="value-cell">${dto.privacyConsent ? 'Yes' : 'No'}</td>
                </tr>
              </table>
              <div class="footer">
                <p>Submitted at: ${submissionDate}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification from the contact form.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  }
}

