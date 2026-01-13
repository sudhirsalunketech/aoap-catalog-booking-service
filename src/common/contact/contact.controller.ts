import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  SubmitContactDto,
  SubmitContactResponseDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { ContactService } from './contact.service';

@ApiTags('Contact')
@Controller('website/contact')
export class ContactController {
  private readonly context = ContactController.name;

  constructor(
    private readonly contactService: ContactService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post('submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit contact form',
    description:
      'Submit a contact form. The form collects first name, last name, phone number, email, message, and consent options. The data will be logged to a file and an email notification will be sent to the admin.',
  })
  @ApiBody({
    type: SubmitContactDto,
    description: 'Contact form data',
    examples: {
      example1: {
        summary: 'Sample contact form submission',
        value: {
          firstName: 'John',
          lastName: 'Doe',
          phoneNo: '+11234567890',
          email: 'john.doe@example.com',
          message: 'I would like to know more about your services.',
          smsConsent: true,
          privacyConsent: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Contact form submission successful',
    type: SubmitContactResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: [
          'First name is required',
          'Last name is required',
          'Email must be a valid email address',
          'Phone number must be in E.164 format',
        ],
        error: 'Bad Request',
      },
    },
  })
  async submitContact(
    @Body() dto: SubmitContactDto,
  ): Promise<SubmitContactResponseDto> {
    this.logger.log('Received contact form submission request', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phoneNo: dto.phoneNo,
    });

    return await this.contactService.submitContact(dto);
  }

  @Get('submissions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all contact form submissions',
    description:
      'Retrieve all contact form submissions from the log file.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of contact form submissions',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '1705324800000-abc123def' },
          timestamp: { type: 'string', example: '2025-01-15T10:30:00.000Z' },
          firstName: { type: 'string', example: 'John' },
          lastName: { type: 'string', example: 'Doe' },
          phoneNo: { type: 'string', example: '+11234567890' },
          email: { type: 'string', example: 'john.doe@example.com' },
          message: { type: 'string', example: 'I would like to know more...' },
          smsConsent: { type: 'boolean', example: true },
          privacyConsent: { type: 'boolean', example: true },
        },
      },
    },
  })
  async getSubmissions(): Promise<any[]> {
    this.logger.log('Contact form submissions requested', this.context);

    return this.contactService.getAllSubmissions();
  }
}

