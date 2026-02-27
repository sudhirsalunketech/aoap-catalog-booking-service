import {
  PaymentRepo,
  PrepareExportOptions,
  WinstonLogger,
  ExportRequestDto,
  ExportRepo,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';
import { FindAllBookingPaymentsDto } from './dto/find-all-booking-payments.dto';

@Injectable()
export class AdminBookingPaymentsService {
  private readonly context = AdminBookingPaymentsService.name;

  constructor(
    private readonly adminBookingPaymentsRepo: PaymentRepo,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
  ) {}

  async getBookingPaymentsList(dto: FindAllBookingPaymentsDto) {
    this.logger.log('Fetching booking payments data...', this.context, {});

    if (!dto.bookingId) {
      throw new BadRequestException('bookingId is required');
    }

    const payments = await this.adminBookingPaymentsRepo.getBookingPayments(
      dto.bookingId,
    );

    this.logger.log(
      'Fetched booking payments data successfully',
      this.context,
      {
        bookingPayments: payments.length,
      },
    );

    return {
      success: true,
      message: 'Booking payments retrieved successfully',
      data: payments,
      total: payments.length,
      page: dto.page ?? 1,
      limit: dto.limit ?? payments.length,
    };
  }

  async getPaymentById(paymentId: string): Promise<any> {
    return this.adminBookingPaymentsRepo.getPaymentById(paymentId);
  }

  public getBookingPaymentsExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'booking_payments_export',
      title: 'Booking Payments Export Report',
    };
  }

  async export(query: FindAllBookingPaymentsDto, body: ExportRequestDto) {
    const opts = this.getBookingPaymentsExportProfile();

    if (!query.bookingId) {
      throw new BadRequestException('bookingId is required');
    }

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: () =>
        this.adminBookingPaymentsRepo.getBookingPayments(query.bookingId),
    });

    return payload;
  }
}
