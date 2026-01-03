import {
  BookingTestimonial,
  BookingTestimonialsRepo,
  BookingTestimonialListFilterDto,
  CreateBookingTestimonialDto,
  UpdateBookingTestimonialDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class BookingTestimonialService {
  private readonly context = BookingTestimonialService.name;

  constructor(
    private readonly testimonialRepo: BookingTestimonialsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async create(
    dto: CreateBookingTestimonialDto,
    userId?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Creating testimonial', this.context, {
      bookingId: dto.bookingId,
      guestId: dto.guestId,
      userId,
    });
    return this.testimonialRepo.create(dto, userId);
  }

  async findAll(filters: BookingTestimonialListFilterDto) {
    this.logger.log('Fetching testimonial list', this.context, { filters });
    return this.testimonialRepo.findAll(filters);
  }

  async findOne(testimonialId: string): Promise<BookingTestimonial> {
    this.logger.log('Fetching testimonial', this.context, { testimonialId });
    return this.testimonialRepo.findOne(testimonialId);
  }

  async update(
    testimonialId: string,
    dto: UpdateBookingTestimonialDto,
    userId?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Updating testimonial', this.context, {
      testimonialId,
      userId,
    });
    return this.testimonialRepo.update(testimonialId, dto, userId);
  }

  async remove(testimonialId: string): Promise<void> {
    this.logger.log('Removing testimonial', this.context, { testimonialId });
    return this.testimonialRepo.remove(testimonialId);
  }
}
