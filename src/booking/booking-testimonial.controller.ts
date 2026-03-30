import {
  BookingTestimonial,
  BookingTestimonialListFilterDto,
  CreateBookingTestimonialDto,
  UpdateBookingTestimonialDto,
  WinstonLogger,
  S3Service,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Post,
  Query,
  Req,
  UnauthorizedException,
  HttpException,
  HttpStatus,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiConsumes,
} from '@nestjs/swagger';

import { BookingTestimonialService } from './booking-testimonial.service';
import type { Request } from 'express';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { SystemConfigService } from '@/common/system-config/system-config.service';

@ApiTags('Booking Testimonials')
@Controller('/booking/testimonial')
export class BookingTestimonialController {
  constructor(
    private readonly testimonialService: BookingTestimonialService,
    private readonly logger: WinstonLogger,
    private readonly s3Service: S3Service,
    private readonly systemConfigService: SystemConfigService,
  ) {}
  private readonly context = BookingTestimonialController.name;

  private readonly ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
  private readonly MAX_IMAGES_CONFIG_KEY =
    'BUSINESS.BOOKING.TESTIMONIAL.MAX_IMAGES';
  private readonly MAX_SIZE_MB_CONFIG_KEY =
    'BUSINESS.BOOKING.TESTIMONIAL.MAX_SIZE_MB';
  private readonly FALLBACK_MAX_IMAGES = 5;
  private readonly FALLBACK_MAX_SIZE_MB = 5;
  private buildApiResponse<T>(
    statusCode: number,
    path: string,
    message: string,
    data: T,
  ): {
    statusCode: number;
    timestamp: string;
    path: string;
    message: string;
    data: T;
  } {
    return {
      statusCode,
      timestamp: new Date().toISOString(),
      path,
      message,
      data,
    };
  }

  @Post()
  @ApiOperation({
    summary: 'Create a new testimonial',
    description: 'Creates a new testimonial for a booking.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['bookingId', 'guestId', 'rating', 'reviewTitle', 'reviewText'],
      properties: {
        bookingId: { type: 'string' },
        guestId: { type: 'string' },
        rating: { type: 'integer', minimum: 1, maximum: 5 },
        reviewTitle: { type: 'string' },
        reviewText: { type: 'string' },
        // Upload image files directly to S3 (same field repeated = multiple files).
        // You can also mix pre-existing URLs via form field `imageUrls` as JSON: ["https://..."]
        // or comma-separated, or use alternate file field names `images` / `imageFiles`.
        imageUrls: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description:
            'One or more image files. In `curl`, repeat `-F "imageUrls=@/path/a.png"` per file (max 20 per field; total limit from system_config). Allowed: jpg, jpeg, png, webp.',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Testimonial created successfully',
  })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'images', maxCount: 20 },
        { name: 'imageFiles', maxCount: 20 },
        { name: 'imageUrls', maxCount: 20 }, // upload files and store URLs into imageUrls
      ],
      {
        // Multer will reject huge files early; final size validation uses system_config.
        limits: { fileSize: 20 * 1024 * 1024 },
      },
    ),
  )
  async create(
    @Body() dto: CreateBookingTestimonialDto,
    @Req() req: Request,
    @UploadedFiles()
    files?: {
      images?: Express.Multer.File[];
      imageFiles?: Express.Multer.File[];
      imageUrls?: Express.Multer.File[];
    },
  ): Promise<{
    statusCode: number;
    timestamp: string;
    path: string;
    message: string;
  }> {
    const path = req.originalUrl || '/api/booking/testimonial';
    try {
      const guestId = dto.guestId || (req.headers['x-aoap-sub'] as string);
      if (!guestId) {
        throw new UnauthorizedException('User not identified in headers');
      }
      dto.guestId = String(guestId);
      const actorName =
        (req.headers['x-aoap-name'] as string) ||
        (req.headers['x-user-name'] as string) ||
        (req.headers['x-aoap-email'] as string) ||
        (req.headers['x-aoap-sub'] as string) ||
        'system';

      // If Swagger/user doesn't send isActive, default to true.
      dto.isActive = dto.isActive ?? true;

      // `CreateBookingTestimonialDto` already normalizes `imageUrls` into `string[]`,
      // but keep a small guard for empty arrays.
      if (dto.imageUrls && dto.imageUrls.length === 0)
        dto.imageUrls = undefined;

      const uploadedUrls = await this.validateAndUploadTestimonialImages({
        dto,
        files,
      });

      if (uploadedUrls.length > 0) {
        const existing = dto.imageUrls || [];
        dto.imageUrls = [...new Set([...existing, ...uploadedUrls])];
      } else if (!dto.imageUrls || dto.imageUrls.length === 0) {
        dto.imageUrls = undefined;
      }

      await this.testimonialService.create(dto, actorName);
      return {
        statusCode: HttpStatus.CREATED,
        timestamp: new Date().toISOString(),
        path,
        message: 'Testimonial created successfully.',
      };
    } catch (error: any) {
      const statusCode =
        Number(error?.status) ||
        Number(error?.statusCode) ||
        HttpStatus.BAD_REQUEST;
      const message = String(
        error?.response?.message ||
          error?.message ||
          'Failed to create testimonial.',
      );
      throw new HttpException(
        this.buildApiResponse(statusCode, path, message, ''),
        statusCode,
      );
    }
  }
  // (imageUrls normalization happens in CreateBookingTestimonialDto via @Transform)

  private async validateAndUploadTestimonialImages({
    dto,
    files,
  }: {
    dto: CreateBookingTestimonialDto;
    files?:
      | {
          images?: Express.Multer.File[];
          imageFiles?: Express.Multer.File[];
          imageUrls?: Express.Multer.File[];
        }
      | undefined;
  }): Promise<string[]> {
    const allFiles: Express.Multer.File[] = [
      ...(files?.images || []),
      ...(files?.imageFiles || []),
      ...(files?.imageUrls || []),
    ];

    if (allFiles.length === 0) return [];

    // Read dynamic limits from system_config.
    // If keys are missing, fallback to defaults used historically.
    const maxImages = await this.getSystemConfigNumber(
      this.MAX_IMAGES_CONFIG_KEY,
      this.FALLBACK_MAX_IMAGES,
    );
    const maxSizeMb = await this.getSystemConfigNumber(
      this.MAX_SIZE_MB_CONFIG_KEY,
      this.FALLBACK_MAX_SIZE_MB,
    );
    const maxFileSizeBytes = Math.floor(maxSizeMb * 1024 * 1024);

    if (maxImages > 0 && allFiles.length > maxImages) {
      throw new BadRequestException(
        `Too many images. Max allowed is ${maxImages}. Received ${allFiles.length}.`,
      );
    }

    const bookingId = String(dto.bookingId);
    const uploadedUrls: string[] = [];

    for (const file of allFiles) {
      if (maxFileSizeBytes > 0 && file.size > maxFileSizeBytes) {
        throw new BadRequestException(
          `Image "${file.originalname}" exceeds max size ${maxSizeMb}MB.`,
        );
      }

      const ext = file.originalname?.split('.').pop()?.toLowerCase() || '';
      if (!ext || !this.ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
        throw new BadRequestException(
          `Invalid image extension for "${file.originalname}". Only jpg, jpeg, png, webp are allowed.`,
        );
      }

      // Upload to S3 (public URL expected by web portal)
      const uniqueKey = `public/testimonials/${bookingId}/${uuidv4()}.${ext}`;
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      if (response?.url) uploadedUrls.push(response.url);
    }

    return uploadedUrls;
  }

  private async getSystemConfigNumber(
    key: string,
    fallback: number,
  ): Promise<number> {
    try {
      const cfg: any = await this.systemConfigService.findByKey(key);
      const raw = cfg?.configValue ?? cfg?.config_value ?? cfg?.value;
      const n = typeof raw === 'string' ? Number(raw) : Number(raw);
      if (Number.isFinite(n)) return n;
    } catch (err: any) {
      this.logger.warn(
        `system_config key not found: ${key}; using fallback`,
        this.context,
        { key, err: err?.message || String(err) },
      );
    }
    return fallback;
  }

  @Get()
  @ApiOperation({
    summary: 'Get testimonials list',
    description: 'Returns paginated list of testimonials.',
  })
  @ApiQuery({ name: 'bookingId', required: false, type: String })
  @ApiQuery({ name: 'guestId', required: false, type: String })
  @ApiQuery({ name: 'rating', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async findAll(
    @Query('bookingId') bookingId?: string,
    @Query('guestId') guestId?: string,
    @Query('rating') rating?: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Req() req?: Request,
  ) {
    const path = req?.originalUrl || '/api/booking/testimonial';
    try {
      const filters: BookingTestimonialListFilterDto = {
        bookingId,
        guestId,
        rating: rating ? Number(rating) : undefined,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      };
      const data = await this.testimonialService.findAll(filters);
      return this.buildApiResponse(
        HttpStatus.OK,
        path,
        'Testimonials fetched successfully.',
        data,
      );
    } catch (error: any) {
      const statusCode =
        Number(error?.status) ||
        Number(error?.statusCode) ||
        HttpStatus.BAD_REQUEST;
      const message = String(
        error?.response?.message ||
          error?.message ||
          'Failed to fetch testimonials.',
      );
      throw new HttpException(
        this.buildApiResponse(statusCode, path, message, ''),
        statusCode,
      );
    }
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get testimonial by ID',
    description: 'Returns a single testimonial by ID.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  async findOne(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<{
    statusCode: number;
    timestamp: string;
    path: string;
    message: string;
  }> {
    const path = req.originalUrl || `/api/booking/testimonial/${id}`;
    try {
      const data = await this.testimonialService.findOne(id);
      return this.buildApiResponse(
        HttpStatus.OK,
        path,
        'Testimonial fetched successfully.',
        data,
      );
    } catch (error: any) {
      const statusCode =
        Number(error?.status) ||
        Number(error?.statusCode) ||
        HttpStatus.BAD_REQUEST;
      const message = String(
        error?.response?.message ||
          error?.message ||
          'Failed to fetch testimonial.',
      );
      throw new HttpException(
        this.buildApiResponse(statusCode, path, message, ''),
        statusCode,
      );
    }
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update a testimonial',
    description: 'Updates an existing testimonial.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        bookingId: { type: 'string' },
        guestId: { type: 'string' },
        rating: { type: 'integer', minimum: 1, maximum: 5 },
        reviewTitle: { type: 'string' },
        reviewText: { type: 'string' },
        isActive: { type: 'boolean' },
        isPublish: { type: 'boolean' },
        imageUrls: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description:
            'One or more image files. Repeat imageUrls field for multiple files. Also supports existing URL strings in payload.',
        },
      },
    },
  })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'images', maxCount: 20 },
        { name: 'imageFiles', maxCount: 20 },
        { name: 'imageUrls', maxCount: 20 },
      ],
      {
        limits: { fileSize: 20 * 1024 * 1024 },
      },
    ),
  )
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBookingTestimonialDto,
    @Req() req: Request,
    @UploadedFiles()
    files?: {
      images?: Express.Multer.File[];
      imageFiles?: Express.Multer.File[];
      imageUrls?: Express.Multer.File[];
    },
  ): Promise<{
    statusCode: number;
    timestamp: string;
    path: string;
    message: string;
  }> {
    const path = req.originalUrl || `/api/booking/testimonial/${id}`;
    try {
      const actorName =
        (req.headers['x-aoap-name'] as string) ||
        (req.headers['x-user-name'] as string) ||
        (req.headers['x-aoap-email'] as string) ||
        (req.headers['x-aoap-sub'] as string) ||
        'system';

      // For multipart update, ensure bookingId exists for upload key path.
      if (!dto.bookingId) {
        const existing = await this.testimonialService.findOne(id);
        dto.bookingId = existing?.bookingId;
      }

      if (dto.imageUrls && dto.imageUrls.length === 0)
        dto.imageUrls = undefined;
      const uploadedUrls = await this.validateAndUploadTestimonialImages({
        dto: dto as unknown as CreateBookingTestimonialDto,
        files,
      });
      if (uploadedUrls.length > 0) {
        const existingUrls = dto.imageUrls || [];
        dto.imageUrls = [...new Set([...existingUrls, ...uploadedUrls])];
      } else if (!dto.imageUrls || dto.imageUrls.length === 0) {
        dto.imageUrls = undefined;
      }

      await this.testimonialService.update(id, dto, actorName);
      return {
        statusCode: HttpStatus.OK,
        timestamp: new Date().toISOString(),
        path,
        message: 'Testimonial updated successfully.',
      };
    } catch (error: any) {
      const statusCode =
        Number(error?.status) ||
        Number(error?.statusCode) ||
        HttpStatus.BAD_REQUEST;
      const message = String(
        error?.response?.message ||
          error?.message ||
          'Failed to update testimonial.',
      );
      throw new HttpException(
        this.buildApiResponse(statusCode, path, message, ''),
        statusCode,
      );
    }
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a testimonial',
    description: 'Deletes a testimonial by ID.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  async remove(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<{
    statusCode: number;
    timestamp: string;
    path: string;
    message: string;
    data: string;
  }> {
    const path = req.originalUrl || `/api/booking/testimonial/${id}`;
    try {
      await this.testimonialService.remove(id);
      return this.buildApiResponse(
        HttpStatus.OK,
        path,
        'Testimonial deleted successfully.',
        '',
      );
    } catch (error: any) {
      const statusCode =
        Number(error?.status) ||
        Number(error?.statusCode) ||
        HttpStatus.BAD_REQUEST;
      const message = String(
        error?.response?.message ||
          error?.message ||
          'Failed to delete testimonial.',
      );
      throw new HttpException(
        this.buildApiResponse(statusCode, path, message, ''),
        statusCode,
      );
    }
  }
}
