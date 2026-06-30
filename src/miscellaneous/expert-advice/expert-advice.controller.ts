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
  SubmitExpertAdviceDto,
  SubmitExpertAdviceResponseDto,
  FilterExpertAdviceDto,
  WinstonLogger,
  ExportRequestDto,
} from '@aoap/aoap-data-layer';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';
import { ExpertAdviceService } from './expert-advice.service';
import type { Response } from 'express';

@ApiTags('Expert Advice')
@Controller('website/expert-advice')
export class ExpertAdviceController {
  private readonly context = ExpertAdviceController.name;

  constructor(
    private readonly expertAdviceService: ExpertAdviceService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit expert advice request',
    description:
      'Submit a request for expert advice. The form collects information about group size, trip type, Side-by-Side (SxS) experience, priorities, name, and contact information. The data will be logged and an email notification will be sent to the admin.',
  })
  @ApiBody({
    type: SubmitExpertAdviceDto,
    description: 'Expert advice request data',
    examples: {
      example1: {
        summary: 'Sample expert advice request',
        value: {
          groupSize: '4',
          tripType: 'Family Vacation',
          sxsExperience: 'Beginner',
          priority: 'Safety',
          name: 'John Doe',
          email: 'john.doe@example.com',
          phone: '+11234567890',
          smsConsent: true,
          privacyConsent: true,
        },
      },
      example2: {
        summary: 'Another example with email only',
        value: {
          groupSize: '8',
          tripType: 'Adventure Trip',
          sxsExperience: 'Intermediate',
          priority: 'Fun and Excitement',
          name: 'Jane Smith',
          email: 'jane.smith@example.com',
          smsConsent: false,
          privacyConsent: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Expert advice request submitted successfully',
    type: SubmitExpertAdviceResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: [
          'Group size is required',
          'Trip type is required',
          'SxS experience is required',
          'Priority is required',
          'Name is required',
          'Contact information is required',
        ],
        error: 'Bad Request',
      },
    },
  })
  async submitExpertAdvice(
    @Body() dto: SubmitExpertAdviceDto,
  ): Promise<SubmitExpertAdviceResponseDto> {
    this.logger.log('Received expert advice request', this.context, {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      groupSize: dto.groupSize,
    });

    return await this.expertAdviceService.submitExpertAdvice(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get expert advice requests with filters',
    description:
      'Retrieve expert advice requests with optional filters, pagination, and sorting. Supports filtering by email, name, phone, group size, trip type, SxS experience, priority, status, consents, date range, and more.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Paginated list of expert advice requests with filters applied',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              requestId: { type: 'string', example: '123' },
              name: { type: 'string', example: 'John Doe' },
              email: { type: 'string', example: 'john.doe@example.com' },
              phone: { type: 'string', example: '+11234567890' },
              groupSize: { type: 'number', example: 4 },
              tripType: { type: 'string', example: 'Family Vacation' },
              sxsExperience: { type: 'string', example: 'Beginner' },
              priority: { type: 'string', example: 'Safety' },
              status: { type: 'string', example: 'PENDING' },
              smsConsent: { type: 'boolean', example: true },
              privacyConsent: { type: 'boolean', example: true },
              isActive: { type: 'boolean', example: true },
              responseNotes: {
                type: 'string',
                example: 'Customer called back',
              },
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
  async getExpertAdviceRequests(
    @Query() filterDto: FilterExpertAdviceDto,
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
    this.logger.log(
      'Expert advice requests requested with filters',
      this.context,
      {
        filters: filterDto,
      },
    );

    return await this.expertAdviceService.getRequestsWithFilters(filterDto);
  }

  @Post('export')
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FilterExpertAdviceDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.expertAdviceService.export(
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
