import {
  BookingTestimonialListFilterDto,
  BookingTestimonialsRepo,
  ExportRepo,
  ExportRequestDto,
  PrepareExportOptions,
  UpdateBookingTestimonialDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminTestimonialsService {
  private readonly context = AdminTestimonialsService.name;

  constructor(
    private readonly bookingTestimonialRepo: BookingTestimonialsRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
  ) {}

  async findAllTestimonials(dto: BookingTestimonialListFilterDto) {
    this.logger.log(
      'Attempting to find booking testimonials',
      this.context,
      dto,
    );

    const result = await this.bookingTestimonialRepo.findAll(dto);

    const data = result.data || [];
    const total = result.total || 0;

    this.logger.log('Found booking testimonials successfully', this.context, {
      count: data.length,
      total,
    });

    return {
      success: true,
      message: 'Found booking testimonials successfully',
      data,
      total,
    };
  }

  async updateTestimonialIsPublish(
    testimonialId: string,
    isPublish: boolean,
    actorName?: string,
  ) {
    this.logger.log(
      'Attempting to update booking publish status...',
      this.context,
      {
        testimonialId,
        isPublish,
        actorName,
      },
    );

    await this.bookingTestimonialRepo.updateTestimonialIsPublish(
      testimonialId,
      isPublish,
      actorName,
    );

    this.logger.log(
      'Updated booking publish status successfully',
      this.context,
      {
        testimonialId,
        isPublish,
        actorName,
      },
    );

    return {
      success: true,
      message: 'Updated booking publish status successfully',
    };
  }

  public getTestimonialsExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'testimonials_export',
      title: 'Testimonials Export Report',
    };
  }

  async export(query: BookingTestimonialListFilterDto, body: ExportRequestDto) {
    const opts = this.getTestimonialsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.bookingTestimonialRepo.findAll(query),
    });

    return payload;
  }
}
