import {
  BookingFrontDeskRepo,
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindWhoIsInTheParkBookingsDto,
  UpdateFrontDeskBookingStatusDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminFrontDeskService {
  private readonly context = AdminFrontDeskService.name;

  constructor(
    private readonly bookingFrontDeskService: BookingFrontDeskRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getArrivalBookings(dto: FindArrivalBookingsDto) {
    this.logger.log('Attempting to find arrival bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getArrivalBookings(dto);
    const data = result.data;
    const total = result.total;

    this.logger.log('Found arrival bookings successfully', this.context, {
      dataCount: data?.length,
      total,
    });

    return {
      success: true,
      message: 'Found arrival bookings successfully!',
      data,
      total,
    };
  }

  async getDepartureBookings(dto: FindDepartureBookingsDto) {
    this.logger.log('Attempting to find departure bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getDepartureBookings(dto);
    const data = result.data;
    const total = result.total;

    this.logger.log('Found departure bookings successfully', this.context, {
      dataCount: data?.length,
      total,
    });

    return {
      success: true,
      message: 'Found departure bookings successfully!',
      data,
      total,
    };
  }

  async getWhoIsInThePark(dto: FindWhoIsInTheParkBookingsDto) {
    this.logger.log(
      'Attempting to find who is in the park bookings...',
      this.context,
      {
        dto,
      },
    );

    const result =
      await this.bookingFrontDeskService.getWhoIsInTheParkBookings(dto);
    const data = result.data;
    const total = result.total;

    this.logger.log(
      'Found who is in the park bookings successfully',
      this.context,
      {
        dataCount: data?.length,
        total,
      },
    );

    return {
      success: true,
      message: 'Found who is in the park bookings successfully!',
      data,
      total,
    };
  }

  async updateFrontDeskBookingStatus(dto: UpdateFrontDeskBookingStatusDto) {
    this.logger.log(
      'Attempting to update front desk booking status...',
      this.context,
      {
        dto,
      },
    );

    const result = await this.bookingFrontDeskService.updateBookingStatus(dto);

    this.logger.log('Updated booking(s) status successfully', this.context, {
      dataCount: result?.length,
    });

    return {
      success: true,
      message: 'Updated booking(s) status successfully',
      data: result,
    };
  }
}
