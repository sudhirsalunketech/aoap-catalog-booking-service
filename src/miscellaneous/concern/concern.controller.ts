import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  SubmitConcernDto,
  SubmitConcernResponseDto,
  FilterConcernDto,
  S3Service,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { v4 as uuidv4 } from 'uuid';
import { ConcernService } from './concern.service';

@ApiTags('Concern')
@Controller('concern')
export class ConcernController {
  private readonly context = ConcernController.name;
  private readonly MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB in bytes
  private readonly ALLOWED_FILE_TYPES = [
    'image/jpeg',
    'image/png',
    'application/pdf',
  ];
  private readonly ALLOWED_FILE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];

  constructor(
    private readonly concernService: ConcernService,
    private readonly s3Service: S3Service,
    private readonly logger: WinstonLogger,
  ) {}

  @Post('submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a concern',
    description:
      'Submit a concern form with optional supporting files. All fields are required except file uploads. Files must be JPG, PNG, or PDF with max size of 2 MB.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [
        'firstName',
        'lastName',
        'phoneNumber',
        'email',
        'typeOfConcern',
        'description',
        'privacyConsent',
      ],
      properties: {
        firstName: {
          type: 'string',
          example: 'John',
          description: 'First name of the person submitting the concern',
        },
        lastName: {
          type: 'string',
          example: 'Doe',
          description: 'Last name of the person submitting the concern',
        },
        phoneNumber: {
          type: 'string',
          example: '+11234567890',
          description:
            'Phone number with country code (e.g., +11234567890, +911234567890)',
        },
        email: {
          type: 'string',
          example: 'john.doe@example.com',
          description: 'Email address',
        },
        typeOfConcern: {
          type: 'string',
          enum: [
            'SERVICE_QUALITY',
            'CLEANLINESS',
            'STAFF_BEHAVIOR',
            'FACILITY_ISSUE',
            'BILLING',
            'SAFETY',
            'NOISE',
            'OTHER',
          ],
          example: 'SERVICE_QUALITY',
          description: 'Type of concern',
        },
        description: {
          type: 'string',
          example: 'The room was not cleaned properly and had a strong odor.',
          description: 'Detailed description of the concern',
        },
        privacyConsent: {
          type: 'boolean',
          example: true,
          description: 'Consent to privacy policy and terms & conditions',
        },
        files: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
          description:
            'Optional supporting files (JPG, PNG, PDF, max 2 MB each)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Concern submitted successfully',
    type: SubmitConcernResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed or file validation error',
  })
  @UseInterceptors(FilesInterceptor('files', 10))
  async submitConcern(
    @Body() dto: SubmitConcernDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ): Promise<SubmitConcernResponseDto> {
    this.logger.log('Received concern submission request', this.context, {
      hasFiles: !!files?.length,
      fileCount: files?.length || 0,
    });

    // Validate privacy consent
    if (!dto.privacyConsent) {
      throw new BadRequestException(
        'You must agree to the Privacy Policy and Terms & Conditions to submit a concern.',
      );
    }

    // Validate and upload files if provided
    let fileUrls: string[] = [];

    if (files && files.length > 0) {
      fileUrls = await this.validateAndUploadFiles(files);
    }

    // Submit the concern
    return await this.concernService.submitConcern(dto, fileUrls);
  }

  private async validateAndUploadFiles(
    files: Express.Multer.File[],
  ): Promise<string[]> {
    const uploadedUrls: string[] = [];

    for (const file of files) {
      // Validate file size
      if (file.size > this.MAX_FILE_SIZE) {
        throw new BadRequestException(
          `File "${file.originalname}" exceeds the maximum size of 2 MB.`,
        );
      }

      // Validate file type
      const fileExtension = file.originalname?.split('.').pop()?.toLowerCase();
      const isValidExtension =
        fileExtension && this.ALLOWED_FILE_EXTENSIONS.includes(fileExtension);
      const isValidMimeType =
        file.mimetype && this.ALLOWED_FILE_TYPES.includes(file.mimetype);

      if (!isValidExtension || !isValidMimeType) {
        throw new BadRequestException(
          `File "${file.originalname}" has an invalid file type. Only JPG, PNG, and PDF files are allowed.`,
        );
      }

      // Upload to S3
      try {
        const uniqueKey = `public/concerns/${uuidv4()}.${fileExtension}`;
        this.logger.log('Uploading file to S3...', this.context, {
          fileName: file.originalname,
          key: uniqueKey,
        });

        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        uploadedUrls.push(response.url);

        this.logger.log('File uploaded successfully', this.context, {
          fileName: file.originalname,
          url: response.url,
        });
      } catch (error) {
        this.logger.error(
          `Failed to upload file: ${file.originalname}`,
          error instanceof Error ? error.stack : String(error),
          this.context,
          { fileName: file.originalname },
        );
        throw new BadRequestException(
          `Failed to upload file "${file.originalname}". Please try again.`,
        );
      }
    }

    return uploadedUrls;
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Get all concern form submissions with filters, pagination, and sorting',
    description:
      'Retrieve all concern form submissions from the database with optional filters, pagination, and sorting.',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search keyword for name, email, phone, or description',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    description: 'Filter by email address',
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
    name: 'phoneNumber',
    required: false,
    description: 'Filter by phone number',
  })
  @ApiQuery({
    name: 'typeOfConcern',
    required: false,
    enum: [
      'SERVICE_QUALITY',
      'CLEANLINESS',
      'STAFF_BEHAVIOR',
      'FACILITY_ISSUE',
      'BILLING',
      'SAFETY',
      'NOISE',
      'OTHER',
    ],
    description: 'Filter by type of concern',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by status',
  })
  @ApiQuery({
    name: 'privacyConsent',
    required: false,
    type: Boolean,
    description: 'Filter by privacy consent',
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
    description: 'Filter by creation date (from, format: YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'createdTo',
    required: false,
    description: 'Filter by creation date (to, format: YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number',
    type: Number,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Items per page',
    type: Number,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    description: 'Sort by field (e.g., createdAt, firstName)',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['ASC', 'DESC'],
    description: 'Sort order',
  })
  @ApiResponse({
    status: 200,
    description: 'List of concern form submissions with pagination metadata',
  })
  async getConcerns(@Query() filterDto: FilterConcernDto) {
    this.logger.log(
      'Concern form submissions requested with filters',
      this.context,
      filterDto,
    );
    return await this.concernService.getConcernsWithFilters(filterDto);
  }
}
