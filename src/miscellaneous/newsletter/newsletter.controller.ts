import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  SubscribeNewsletterDto,
  SubscribeNewsletterResponseDto,
  UnsubscribeNewsletterDto,
  UnsubscribeNewsletterResponseDto,
  FilterNewsletterDto,
  WinstonLogger,
  ExportRequestDto,
} from '@aoap/aoap-data-layer';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';
import { NewsletterService } from './newsletter.service';
import type { Response } from 'express';

@ApiTags('Newsletter')
@Controller('website/newsletter')
export class NewsletterController {
  private readonly context = NewsletterController.name;

  constructor(
    private readonly newsletterService: NewsletterService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post('subscribe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Subscribe to newsletter',
    description:
      'Subscribe to the newsletter. The form collects name and email address. The data will be logged and an email notification will be sent to the admin.',
  })
  @ApiBody({
    type: SubscribeNewsletterDto,
    description: 'Newsletter subscription data',
    examples: {
      example1: {
        summary: 'Sample newsletter subscription',
        value: {
          name: 'John Doe',
          email: 'john.doe@example.com',
          smsConsent: false,
          privacyConsent: true,
        },
      },
      example2: {
        summary: 'Another example',
        value: {
          name: 'Jane Smith',
          email: 'jane.smith@example.com',
          smsConsent: true,
          privacyConsent: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Newsletter subscription successful',
    type: SubscribeNewsletterResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: [
          'Name is required',
          'Email is required',
          'Email must be a valid email address',
          'Privacy policy consent must be a boolean value',
          'Privacy policy consent is required',
        ],
        error: 'Bad Request',
      },
    },
  })
  async subscribeNewsletter(
    @Body() dto: SubscribeNewsletterDto,
  ): Promise<SubscribeNewsletterResponseDto> {
    this.logger.log('Received newsletter subscription request', this.context, {
      name: dto.name,
      email: dto.email,
    });

    return await this.newsletterService.subscribeNewsletter(dto);
  }

  @Post('unsubscribe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Unsubscribe from newsletter',
    description:
      'Unsubscribe from the newsletter. Only email address is required. The data will be logged and an email notification will be sent to the admin.',
  })
  @ApiBody({
    type: UnsubscribeNewsletterDto,
    description: 'Newsletter unsubscribe data',
    examples: {
      example1: {
        summary: 'Sample newsletter unsubscribe',
        value: {
          email: 'john.doe@example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Newsletter unsubscribe successful',
    type: UnsubscribeNewsletterResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: ['Email is required', 'Email must be a valid email address'],
        error: 'Bad Request',
      },
    },
  })
  async unsubscribeNewsletter(
    @Body() dto: UnsubscribeNewsletterDto,
  ): Promise<UnsubscribeNewsletterResponseDto> {
    this.logger.log('Received newsletter unsubscribe request', this.context, {
      email: dto.email,
    });

    return await this.newsletterService.unsubscribeNewsletter(dto);
  }

  @Get('subscribe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get newsletter subscriptions with filters',
    description:
      'Retrieve newsletter subscriptions with optional filters, pagination, and sorting. Supports filtering by email, name, consents, active status, date range, and more.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Paginated list of newsletter subscriptions with filters applied',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              subscriptionId: { type: 'string', example: '123' },
              name: { type: 'string', example: 'John Doe' },
              email: { type: 'string', example: 'john.doe@example.com' },
              smsConsent: { type: 'boolean', example: true },
              privacyConsent: { type: 'boolean', example: true },
              isActive: { type: 'boolean', example: true },
              createdAt: {
                type: 'string',
                example: '2025-01-15T10:30:00.000Z',
              },
              updatedAt: {
                type: 'string',
                example: '2025-01-15T10:30:00.000Z',
              },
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
  async getSubscriptions(@Query() filterDto: FilterNewsletterDto): Promise<{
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
    this.logger.log(
      'Newsletter subscriptions requested with filters',
      this.context,
      {
        filters: filterDto,
      },
    );

    return await this.newsletterService.getSubscriptionsWithFilters(filterDto);
  }

  @Post('export')
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FilterNewsletterDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.newsletterService.export(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
