import {
  BookingPricingRepo,
  CreateBookingPricingLineDto,
  FindAllBookingPricingDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminBookingPricingService {
  private readonly context = AdminBookingPricingService.name;

  constructor(
    private readonly bookingPricingRepo: BookingPricingRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async findAllBookingPricings(dto: FindAllBookingPricingDto) {
    this.logger.log('Fetching all booking pricings...', this.context, dto);

    const bookingPricings =
      await this.bookingPricingRepo.findAllBookingPricings(dto);

    this.logger.log('Fetched all booking pricings successfully', this.context);

    return {
      success: true,
      message: 'Fetched all booking pricings successfully',
      data: bookingPricings,
    };
  }

  async createNewBookingPricing(dto: CreateBookingPricingLineDto) {
    this.logger.log('Create new booking pricing...', this.context, dto);

    const bookingPricings =
      await this.bookingPricingRepo.createNewBookingPricing(dto);

    this.logger.log('Create new booking pricing successfully', this.context);

    return {
      success: true,
      message: 'Create new booking pricing successfully',
      data: bookingPricings,
    };
  }

  // async updateBookingPricing(dto: UpdateBookingPricin){}
}
