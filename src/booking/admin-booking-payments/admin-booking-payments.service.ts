import {
  PaymentRepo,
  PrepareExportOptions,
  WinstonLogger,
  ExportRequestDto,
  ExportRepo,
  FindAllBookingPaymentsDto,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';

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

    const bookingPayments =
      await this.adminBookingPaymentsRepo.getAllBookingPayments(dto);

    this.logger.log(
      'Fetched booking payments data successfully',
      this.context,
      {
        bookingPayments: bookingPayments.total,
      },
    );

    return {
      success: true,
      message: 'Booking payments retrieved successfully',
      ...bookingPayments,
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
      booleanToYesNo: true,
      includeOnly: [],
      pdfIncludeOnly: [
        'bookingCode',
        'paymentMethod',
        'transactionId',
        'amount',
        'status',
        'paidAt',
        'direction',
        'createdAt',
        'updatedAt',
      ],
      filePrefix: 'booking_payments_export',
      title: 'Booking Payments Report',
    };
  }

  async export(query: FindAllBookingPaymentsDto, body: ExportRequestDto) {
    const opts = this.getBookingPaymentsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: async () => {
        const { data, total } =
          await this.adminBookingPaymentsRepo.getAllBookingPayments(query);

        return {
          total,
          data: data.map((payment) => {
            const { booking, gatewayResponse, ...fields } = payment;
            return {
              ...fields,
              bookingCode: booking?.bookingCode ?? '',
            };
          }),
        };
      },
    });

    return payload;
  }
}
