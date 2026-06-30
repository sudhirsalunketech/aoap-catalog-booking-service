import {
  BookingUpcomingRepo,
  ExportRepo,
  ExportRequestDto,
  GetUpcomingBookingDto,
  PrepareExportOptions,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminUpcomingBookingsService {
  private readonly context = AdminUpcomingBookingsService.name;

  constructor(
    private readonly bookingUpcomingRepo: BookingUpcomingRepo,
    private readonly exportService: ExportRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getUpcomingBookings(dto: GetUpcomingBookingDto) {
    this.logger.log('Fetching upcoming bookings...', this.context, dto);

    const result = await this.bookingUpcomingRepo.getUpcomingBookings(dto);

    this.logger.log(
      'Fetched upcoming bookings successfully',
      this.context,
      result,
    );

    return {
      success: true,
      message: 'Upcoming bookings fetched successfully',
      ...result,
    };
  }

  async getUpcomingBookingsExportData(dto: GetUpcomingBookingDto) {
    this.logger.log(
      'Fetching upcoming bookings export data...',
      this.context,
      dto,
    );

    const result = await this.bookingUpcomingRepo.getUpcomingBookings(dto);

    const data = result.data || [];
    const total = result.total || 0;

    const formattedData = data.map((booking) => ({
      bookingId: booking.bookingId,
      bookingCode: booking.bookingCode,
      guestName:
        `${booking.guest?.profile.firstName || ''} ${booking.guest?.profile.lastName || ''}`.trim() ||
        'N/A',
      guestEmail: booking.guest?.email || 'N/A',
      guestMobile: booking.guest?.mobile || 'N/A',
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      totalGuests: booking.totalGuests,
      totalAmount: booking.totalAmount,
      status: booking.status,
      createdAt: booking.createdAt,
    }));

    this.logger.log(
      'Fetched upcoming bookings export data successfully',
      this.context,
      result,
    );

    return {
      success: true,
      message: 'Upcoming bookings export data fetched successfully',
      data: formattedData,
      total,
    };
  }

  public getUpcomingBookingsExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By', 'Id'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'product_units_export',
      title: 'Catalog Product Units Export Report',
    };
  }

  async export(query: GetUpcomingBookingDto, body: ExportRequestDto) {
    const opts = this.getUpcomingBookingsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.getUpcomingBookingsExportData(query),
    });

    return payload;
  }
}
