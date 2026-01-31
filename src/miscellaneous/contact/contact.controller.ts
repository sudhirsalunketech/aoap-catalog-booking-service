import {
  SubmitContactDto,
  SubmitContactResponseDto,
  FilterContactDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ContactService } from './contact.service';

@ApiTags('Contact')
@Controller('website/contact-us')
export class ContactController {
  private readonly context = ContactController.name;

  constructor(
    private readonly contactService: ContactService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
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

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get contact form submissions with filters',
    description:
      'Retrieve contact form submissions with optional filters, pagination, and sorting. Supports filtering by email, name, phone, status, consents, date range, and more.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of contact form submissions with filters applied',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              contactId: { type: 'string', example: '123' },
              firstName: { type: 'string', example: 'John' },
              lastName: { type: 'string', example: 'Doe' },
              phoneNo: { type: 'string', example: '+11234567890' },
              email: { type: 'string', example: 'john.doe@example.com' },
              message: { type: 'string', example: 'I would like to know more...' },
              smsConsent: { type: 'boolean', example: true },
              privacyConsent: { type: 'boolean', example: true },
              status: { type: 'string', example: 'PENDING' },
              isActive: { type: 'boolean', example: true },
              createdAt: { type: 'string', example: '2025-01-15T10:30:00.000Z' },
              updatedAt: { type: 'string', example: '2025-01-15T10:30:00.000Z' },
            },
          },
        },
        pagination: {
          type: 'object',
          properties: {
            page: { type: 'number', example: 1 },
            limit: { type: 'number', example: 10 },
            total: { type: 'number', example: 100 },
            totalPages: { type: 'number', example: 10 },
            hasNext: { type: 'boolean', example: true },
            hasPrevious: { type: 'boolean', example: false },
          },
        },
      },
    },
  })
  async getSubmissions(
    @Query() filterDto: FilterContactDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
  }> {
    this.logger.log('Contact form submissions requested with filters', this.context, {
      filters: filterDto,
    });

    return await this.contactService.getSubmissionsWithFilters(filterDto);
  }
}
