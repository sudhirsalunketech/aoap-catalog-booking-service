import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  AREA_OF_EXPERTISE_OPTIONS,
  ExportRequestDto,
  FilterCareerApplicationDto,
  S3Service,
  SubmitCareerApplicationDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';
import { careerConfig, CAREER_RESUME_MAX_SIZE_BYTES } from '@/config/config';
import { CareerService } from './career.service';
import type { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

@ApiTags('Career')
@Controller('website/career-applications')
export class CareerController {
  private readonly context = CareerController.name;

  constructor(
    private readonly careerService: CareerService,
    private readonly s3Service: S3Service,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('resume', {
      limits: { fileSize: CAREER_RESUME_MAX_SIZE_BYTES },
    }),
  )
  @ApiOperation({
    summary: 'Submit a career application',
    description:
      '**Frontend:** Use `Content-Type: multipart/form-data`. Build a `FormData`, append each field, then append the file with key **`resume`** (PDF only, max 5 MB). Example: `formData.append("resume", file)`. File is uploaded to S3. Files with embedded scripts or other unsafe content are rejected.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description:
      'Multipart form: all fields + required file **resume** (PDF, max 5 MB). Swagger "Try it out" shows a file picker for resume.',
    schema: {
      type: 'object',
      required: [
        'firstName',
        'lastName',
        'phoneCountryCode',
        'phoneNumber',
        'email',
        'currentLocation',
        'areaOfExpertise',
        'totalExperienceYears',
        'skillsDescription',
        'resume',
        'privacyConsent',
      ],
      properties: {
        firstName: {
          type: 'string',
          example: 'John',
          description: 'First name',
        },
        lastName: { type: 'string', example: 'Doe', description: 'Last name' },
        phoneCountryCode: {
          type: 'string',
          example: '+1',
          description: 'Country code',
        },
        phoneNumber: {
          type: 'string',
          example: '5807627729',
          description: 'Phone number',
        },
        email: {
          type: 'string',
          example: 'john.doe@example.com',
          description: 'Email',
        },
        currentLocation: {
          type: 'string',
          example: 'Phoenix, AZ',
          description: 'Current location',
        },
        areaOfExpertise: {
          type: 'string',
          enum: [...AREA_OF_EXPERTISE_OPTIONS],
          example: 'Housekeeping',
          description:
            'Area of expertise (required). Dropdown: Housekeeping, Guides & Activities, Food & Beverage, Admin, Finance, HR, General Management, Others.',
        },
        totalExperienceYears: {
          type: 'number',
          example: 5,
          description: 'Years of experience (0–100, integer only)',
        },
        skillsDescription: {
          type: 'string',
          example: '5+ years in operations and customer service.',
          description: 'Skills description',
        },
        resume: {
          type: 'string',
          format: 'binary',
          description:
            'Resume file (PDF only, max 5 MB). Embedded scripts / unsafe content are rejected.',
        },
        privacyConsent: {
          type: 'boolean',
          example: true,
          description: 'Privacy consent',
        },
      },
      example: {
        firstName: 'John',
        lastName: 'Doe',
        phoneCountryCode: '+1',
        phoneNumber: '5807627729',
        email: 'john.doe@example.com',
        currentLocation: 'Phoenix, AZ',
        areaOfExpertise: 'Housekeeping',
        totalExperienceYears: 5,
        skillsDescription: '5+ years in operations and customer service.',
        privacyConsent: true,
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Career application submitted successfully',
  })
  @ApiResponse({
    status: 400,
    description:
      'Bad request - Validation failed, invalid file, or file rejected (e.g. embedded script)',
  })
  async submit(
    @Body() dto: SubmitCareerApplicationDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    this.logger.log('Received career application submission', this.context, {
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
      hasResumeFile: !!file,
    });

    if (!file) {
      throw new BadRequestException(
        'Resume file is required. Upload a file using the form field "resume".',
      );
    }
    dto.resumeUrl = await this.validateAndUploadResume(file);
    return this.careerService.submitApplication(
      dto as SubmitCareerApplicationDto & { resumeUrl: string },
    );
  }

  /**
   * Validate resume file (extension + MIME + size), reject embedded scripts/unsafe content, then upload to S3.
   */
  private async validateAndUploadResume(
    file: Express.Multer.File,
  ): Promise<string> {
    const ext = file.originalname?.split('.').pop()?.toLowerCase();
    const allowedExtensions = careerConfig.resumeAllowedExtensions;
    const allowedMimeTypes = careerConfig.resumeAllowedMimeTypes as Record<
      string,
      string
    >;
    const maxSize = careerConfig.resumeMaxSizeBytes;

    if (!ext || !allowedExtensions.includes(ext)) {
      throw new BadRequestException(
        `Invalid resume file type. Allowed: ${allowedExtensions.join(', ').toUpperCase()}.`,
      );
    }
    const expectedMime = allowedMimeTypes[ext];
    if (!expectedMime || file.mimetype !== expectedMime) {
      throw new BadRequestException(
        `Invalid resume file type. Allowed: ${allowedExtensions.join(', ').toUpperCase()}.`,
      );
    }
    if (file.size > maxSize) {
      throw new BadRequestException(
        `Resume file exceeds maximum size of ${Math.round(maxSize / 1024 / 1024)} MB.`,
      );
    }

    this.rejectUnsafeFileContent(file.buffer, ext);

    const key = `public/career-resumes/${uuidv4()}.${ext}`;
    this.logger.log('Uploading resume to S3...', this.context, {
      key,
      originalName: file.originalname,
    });
    const { url } = await this.s3Service.putObject(key, file.buffer);
    this.logger.log('Resume uploaded to S3', this.context, { url });
    return url;
  }

  /**
   * Reject file if it contains embedded scripts or other unsafe content (e.g. PDF with JavaScript).
   * Reduces risk of script injection / XSS when the file is viewed or processed.
   */
  private rejectUnsafeFileContent(buffer: Buffer, _ext: string): void {
    const str = buffer.toString('binary');
    const dangerous: { search: string; name: string }[] = [
      { search: '/JS ', name: 'PDF JavaScript object' },
      { search: '/JavaScript', name: 'PDF JavaScript' },
      { search: '/OpenAction', name: 'PDF auto-action' },
      { search: '/AA ', name: 'PDF additional actions' },
      { search: '/Launch', name: 'PDF launch action' },
      { search: '/SubmitForm', name: 'PDF form submit' },
      { search: '/ImportData', name: 'PDF import data' },
      { search: 'eval(', name: 'eval call' },
    ];

    for (const { search, name } of dangerous) {
      if (str.includes(search)) {
        this.logger.warn(
          'Resume file rejected: unsafe content detected',
          this.context,
          { pattern: name },
        );
        throw new BadRequestException(
          'Resume file was rejected: it may contain scripts or unsafe content. Please upload a clean PDF without embedded JavaScript or actions.',
        );
      }
    }
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get career applications with filters',
    description:
      'Retrieve career applications with optional filters, pagination, and sorting. Supports filtering by email, name, status, area of expertise, date range, and more.',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search in name, email, location',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    description: 'Filter by applicant email',
  })
  @ApiQuery({
    name: 'firstName',
    required: false,
    description: 'Filter by first name',
  })
  @ApiQuery({
    name: 'lastName',
    required: false,
    description: 'Filter by last name',
  })
  @ApiQuery({
    name: 'areaOfExpertise',
    required: false,
    description: 'Filter by area of expertise (exact match)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by status (PENDING, IN_REVIEW, SHORTLISTED, etc.)',
  })
  @ApiQuery({
    name: 'isActive',
    required: false,
    type: Boolean,
    description: 'Filter by active status',
  })
  @ApiQuery({
    name: 'createdFrom',
    required: false,
    description: 'Created date from (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'createdTo',
    required: false,
    description: 'Created date to (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (1-based)',
    type: Number,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Page size',
    type: Number,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    description: 'Sort field (e.g. createdAt, email)',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['ASC', 'DESC'],
    description: 'Sort order',
  })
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
    this.logger.log(
      'Career applications list requested with filters',
      this.context,
      { filters: filter },
    );
    return this.careerService.listApplications(filter);
  }

  @Get('areas-of-expertise')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Area of Expertise dropdown options',
    description:
      'Returns hardcoded dropdown values for Area of Expertise (not from sub_category). Use for UI select.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of area of expertise options',
    schema: {
      type: 'array',
      items: { type: 'string' },
      example: ['Operations', 'Customer Service', 'Tour Guide'],
    },
  })
  getAreasOfExpertise(): string[] {
    return this.careerService.getAreasOfExpertise();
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
    description:
      'Export filtered career applications as CSV or PDF. Use same query params as GET list for filters.',
  })
  @ApiResponse({ status: 200, description: 'File download (CSV or PDF)' })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FilterCareerApplicationDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.careerService.export(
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
