import {
  BookingFrontDeskRepo,
  BookingStatusEnum,
  BookingStatusRepo,
  BookingUnit,
  ExportRepo,
  ExportRequestDto,
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindWhoIsInTheParkBookingsDto,
  joinBy,
  PaymentStatusEnum,
  PrepareExportOptions,
  UpdateFrontDeskBookingStatusDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

type BookingExportData = {
  bookingCode: string;
  status: BookingStatusEnum;
  guest: string;
  email?: string;
  mobile?: string;
  unit: string;
  checkInDate: Date | null;
  checkOutDate: Date | null;
  totalGuests: number;
  totalAmount: number;
  pendingAmount: number;
};

@Injectable()
export class AdminFrontDeskService {
  private readonly context = AdminFrontDeskService.name;

  constructor(
    private readonly bookingFrontDeskService: BookingFrontDeskRepo,
    private readonly bookingStatusService: BookingStatusRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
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

    const result = await this.bookingStatusService.updateBookingUnitStatus(dto);

    this.logger.log('Updated booking(s) status successfully', this.context, {
      dataCount: result?.length,
    });

    return {
      success: true,
      message: 'Updated booking(s) status successfully',
      data: result,
    };
  }

  // ====== Export arrivals data ======
  async getArrivalBookingsExportData(dto: FindArrivalBookingsDto) {
    this.logger.log('Attempting to find arrival bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getArrivalBookings(dto);
    const data = result.data || [];
    const total = result.total;

    const exportData = this.getBookingExportData(data);

    this.logger.log('Found arrival bookings successfully', this.context, {
      dataCount: exportData?.length,
      total,
    });

    return {
      data: exportData,
      total,
    };
  }

  async exportArrivals(query: FindArrivalBookingsDto, body: ExportRequestDto) {
    const opts = this.getFrontDeskExportProfile({
      filePrefix: 'arrival_bookings_export',
      title: 'Arrival Bookings Export Report',
    });

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.getArrivalBookingsExportData(query),
    });

    return payload;
  }

  // ====== Export departures data ======
  async getDepartureBookingsExportData(dto: FindDepartureBookingsDto) {
    this.logger.log('Attempting to find departure bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getDepartureBookings(dto);
    const data = result.data || [];
    const total = result.total;

    const exportData = this.getBookingExportData(data);

    this.logger.log('Found departure bookings successfully', this.context, {
      dataCount: exportData?.length,
      total,
    });

    return {
      data: exportData,
      total,
    };
  }

  async exportDepartures(
    query: FindArrivalBookingsDto,
    body: ExportRequestDto,
  ) {
    const opts = this.getFrontDeskExportProfile({
      filePrefix: 'departure_bookings_export',
      title: 'Departure Bookings Export Report',
    });

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.getDepartureBookingsExportData(query),
    });

    return payload;
  }

  // ====== Export who is in the park data ======
  async getWhoIsInTheParkBookingsExportData(
    dto: FindWhoIsInTheParkBookingsDto,
  ) {
    this.logger.log(
      'Attempting to find who is in the park bookings...',
      this.context,
      {
        dto,
      },
    );

    const result =
      await this.bookingFrontDeskService.getWhoIsInTheParkBookings(dto);
    const data = result.data || [];
    const total = result.total;

    const exportData = this.getBookingExportData(data);

    this.logger.log(
      'Found who is in the park bookings successfully',
      this.context,
      {
        dataCount: exportData?.length,
        total,
      },
    );

    return {
      data: exportData,
      total,
    };
  }

  async exportWhoIsInThePark(
    query: FindArrivalBookingsDto,
    body: ExportRequestDto,
  ) {
    const opts = this.getFrontDeskExportProfile({
      filePrefix: 'who_is_in_the_park_bookings_export',
      title: 'Who Is In The Park Bookings Export Report',
    });

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () => this.getWhoIsInTheParkBookingsExportData(query),
    });

    return payload;
  }

  public getFrontDeskExportProfile({
    filePrefix,
    title,
  }: {
    filePrefix?: string;
    title?: string;
  }): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: [],
      excludePrefixes: ['_'],
      excludeSuffixes: ['By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToTrueFalse: true,
      includeOnly: [],
      filePrefix,
      title,
    };
  }

  // ====== Helpers data ======

  private getBookingExportData(bookingUnitsData: BookingUnit[]) {
    const cleanedData: BookingExportData[] = [];

    for (const bookingUnit of bookingUnitsData) {
      const booking = bookingUnit.booking;

      // Booking meta data
      const bookingCode = booking.bookingCode;
      const status: BookingStatusEnum = booking.status as BookingStatusEnum;

      // Guest related data
      const guestFirstName = booking.guest?.profile?.firstName;
      const guestLastName = booking.guest?.profile?.lastName;
      const guestEmail = booking.guest?.email;
      const guestMobile = booking.guest?.mobile;
      const totalGuests = booking.totalGuests;
      const guestValues: string[] = [];

      if (guestFirstName) guestValues.push(guestFirstName);
      if (guestLastName) guestValues.push(guestLastName);

      // Units related data
      const unitNames: string[] = [];
      if (bookingUnit.product?.name) unitNames.push(bookingUnit.product.name);
      if (bookingUnit.unit?.name) unitNames.push(bookingUnit.unit.name);

      // Booking dates
      const checkInDate = booking.checkInDate;
      const checkOutDate = booking.checkOutDate;

      // Pricing breakdown
      const totalAmount = booking.totalAmount;
      const paidAmount =
        booking.payments
          ?.filter((p) => p.status === PaymentStatusEnum.COMPLETED)
          .reduce((sum, p) => sum + Number(p.amount), 0) || 0;
      const pendingAmount = Math.max(totalAmount - paidAmount, 0);

      cleanedData.push({
        bookingCode,
        status,
        guest: joinBy(guestValues),
        email: guestEmail,
        mobile: guestMobile,
        unit: joinBy(unitNames, ','),
        checkInDate,
        checkOutDate,
        totalGuests,
        totalAmount,
        pendingAmount,
      });
    }

    return cleanedData;
  }
}
