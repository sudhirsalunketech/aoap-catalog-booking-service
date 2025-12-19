import {
  Booking,
  BookingDetailDto,
  BookingListFilterDto,
  BookingsRepo,
  CreateBookingDto,
  PaymentRepo,
  PaymentResponseDto,
  ProcessPaymentDto,
  UserBookingListDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class BookingService {
  private readonly context = BookingService.name;

  constructor(
    private readonly bookingsRepo: BookingsRepo,
    private readonly paymentRepo: PaymentRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getAdminBookings(filters: BookingListFilterDto) {
    this.logger.log('Fetching admin booking list', this.context, { filters });
    return this.bookingsRepo.getBookingList(filters);
  }

  async getUserBookings(guestId: number | string): Promise<UserBookingListDto> {
    this.logger.log('Fetching user bookings', this.context, { guestId });
    return this.bookingsRepo.getUserBookings(guestId);
  }

  async createBooking(
    dto: CreateBookingDto,
    userId?: string,
  ): Promise<Booking> {
    this.logger.log('Creating booking', this.context, {
      guestId: dto.guestId,
      unitsCount: dto.units.length,
      userId,
    });
    return this.bookingsRepo.createBooking(dto, userId);
  }

  async processPayment(
    dto: ProcessPaymentDto,
    userId?: string,
  ): Promise<PaymentResponseDto> {
    this.logger.log('Processing payment', this.context, {
      bookingCode: dto.bookingCode,
      paymentOption: dto.paymentOption,
      userId,
    });
    return this.paymentRepo.processPayment(dto, userId);
  }

  async getBookingPayments(bookingId: string) {
    this.logger.log('Fetching booking payments', this.context, { bookingId });
    return this.paymentRepo.getBookingPayments(bookingId);
  }

  async getBookingDetail(bookingId: string): Promise<BookingDetailDto> {
    this.logger.log('Fetching booking details', this.context, { bookingId });
    return this.bookingsRepo.getBookingDetail(bookingId);
  }

  async getBookingDetailByCode(bookingCode: string): Promise<BookingDetailDto> {
    this.logger.log('Fetching booking details by code', this.context, {
      bookingCode,
    });
    return this.bookingsRepo.getBookingDetailByCode(bookingCode);
  }
}
