import {
  BookingTestimonial,
  BookingTestimonialsRepo,
  BookingsRepo,
  BookingTestimonialListFilterDto,
  CreateBookingTestimonialDto,
  GuestsRepo,
  NotificationSendTypeEnum,
  UpdateBookingTestimonialDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class BookingTestimonialService {
  private readonly context = BookingTestimonialService.name;
  private readonly notificationServiceUrl: string;
  private readonly testimonialAdminEmail: string;

  constructor(
    private readonly testimonialRepo: BookingTestimonialsRepo,
    private readonly bookingsRepo: BookingsRepo,
    private readonly guestsRepo: GuestsRepo,
    private readonly configService: ConfigService,
    private readonly logger: WinstonLogger,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') || '';
    this.testimonialAdminEmail =
      this.configService.get<string>('ADMIN_EMAIL') || '';
  }

  async create(
    dto: CreateBookingTestimonialDto,
    actorName?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Creating testimonial', this.context, {
      bookingId: dto.bookingId,
      guestId: dto.guestId,
      actorName,
    });
    return this.testimonialRepo.create(dto, actorName);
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
    actorName?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Updating testimonial', this.context, {
      testimonialId,
      actorName,
    });
    return this.testimonialRepo.update(testimonialId, dto, actorName);
  }

  async remove(testimonialId: string): Promise<void> {
    this.logger.log('Removing testimonial', this.context, { testimonialId });
    return this.testimonialRepo.remove(testimonialId);
  }
}
