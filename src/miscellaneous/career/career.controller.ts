import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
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
  ExportRequestDto,
  FilterCareerApplicationDto,
  SubmitCareerApplicationDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { CareerService } from './career.service';
import type { Response } from 'express';

@ApiTags('Career')
@Controller('website/career-applications')
export class CareerController {
  private readonly context = CareerController.name;

  constructor(
    private readonly careerService: CareerService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a career application',
    description:
      'Submit a career application. Data is saved, admin is notified by email, and the application is synced to GoHighLevel in the background.',
  })
  @ApiBody({
    type: SubmitCareerApplicationDto,
    description: 'Career application payload',
    schema: {
      example: {
        firstName: 'John',
        lastName: 'Doe',
        phoneCountryCode: '+1',
        phoneNumber: '5807627729',
        email: 'john.doe@example.com',
        currentLocation: 'Phoenix, AZ',
        areaOfExpertiseId: 101,
        totalExperienceYears: 5,
        skillsDescription:
          '5+ years of experience in off-road adventure operations, customer handling and tour planning.',
        resumeUrl: 'https://cdn.example.com/resumes/john-doe-resume.pdf',
        privacyConsent: true,
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Career application submitted successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - Validation failed' })
  async submit(@Body() dto: SubmitCareerApplicationDto) {
    this.logger.log('Received career application submission', this.context, {
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
    });
    return this.careerService.submitApplication(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get career applications with filters',
    description:
      'Retrieve career applications with optional filters, pagination, and sorting. Supports filtering by email, name, status, area of expertise, date range, and more.',
  })
  @ApiQuery({ name: 'search', required: false, description: 'Search in name, email, location' })
  @ApiQuery({ name: 'email', required: false, description: 'Filter by applicant email' })
  @ApiQuery({ name: 'firstName', required: false, description: 'Filter by first name' })
  @ApiQuery({ name: 'lastName', required: false, description: 'Filter by last name' })
  @ApiQuery({ name: 'areaOfExpertiseId', required: false, description: 'Filter by area of expertise (sub category ID)', type: Number })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status (PENDING, IN_REVIEW, SHORTLISTED, etc.)' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean, description: 'Filter by active status' })
  @ApiQuery({ name: 'createdFrom', required: false, description: 'Created date from (YYYY-MM-DD)' })
  @ApiQuery({ name: 'createdTo', required: false, description: 'Created date to (YYYY-MM-DD)' })
  @ApiQuery({ name: 'page', required: false, description: 'Page number (1-based)', type: Number })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size', type: Number })
  @ApiQuery({ name: 'sortBy', required: false, description: 'Sort field (e.g. createdAt, email)' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'], description: 'Sort order' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of career applications with filters applied',
    schema: {
      type: 'object',
      properties: {
        data: { type: 'array', items: { type: 'object' } },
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
  async list(@Query() filter: FilterCareerApplicationDto) {
    this.logger.log('Career applications list requested with filters', this.context, { filters: filter });
    return this.careerService.listApplications(filter);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get career application by ID' })
  @ApiResponse({ status: 200, description: 'Career application details' })
  @ApiResponse({ status: 404, description: 'Application not found' })
  async get(@Param('id') id: string) {
    return this.careerService.getApplication(id);
  }

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Export career applications',
    description: 'Export filtered career applications as CSV or PDF. Use same query params as GET list for filters.',
  })
  @ApiResponse({ status: 200, description: 'File download (CSV or PDF)' })
  async export(
    @Query() query: FilterCareerApplicationDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.careerService.export(query, body);
    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );
    return res.send(payload.payload);
  }
}

