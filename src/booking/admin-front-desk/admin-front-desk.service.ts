import { concernConfig } from '@/config/config';
import {
  Booking,
  BookingFrontDeskRepo,
  BookingHistorySharedRepo,
  BookingHistorySideEffectRecord,
  BookingStatusEnum,
  BookingStatusRepo,
  BookingUnit,
  BookingsRepo,
  collectActiveBookingGuests,
  ExportRepo,
  ExportRequestDto,
  FindArrivalBookingsDto,
  FindDepartureBookingsDto,
  FindFrontDeskBookingsBaseDto,
  FindWhoIsInTheParkBookingsDto,
  NotificationSendTypeEnum,
  PostChangeAction,
  PaymentStatusEnum,
  PostChangeActionEntry,
  PrepareExportOptions,
  UpdateBookingUnitStatusDto,
  WinstonLogger,
  joinBy,
  sendEmailPostChangeAction,
  isBookingUnitWaiverSigned,
  pickPrimaryBookingGuest,
  FrontDeskBookingUnitRow,
  toFrontDeskExportQuery,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getEmailTemplateKeywordDefaults } from './email-template-keywords.util';
import { buildGuestCheckedInAdminEmailHtml } from './guest-checked-in-admin-email';
import {
  CheckedInEmailUnit,
  buildGuestCheckedInEmailHtml,
} from './guest-checked-in-email';
import { buildGuestCheckedOutAdminEmailHtml } from './guest-checked-out-admin-email';
import { buildGuestCheckedOutEmailHtml } from './guest-checked-out-email';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';

type BookingExportData = {
  bookingCode: string;
  status: BookingStatusEnum;
  bookingStatus: BookingStatusEnum;
  waiverSigned: boolean;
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
    private readonly bookingsRepo: BookingsRepo,
    private readonly bookingHistorySharedRepo: BookingHistorySharedRepo,
    private readonly config: ConfigService,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
    @InjectRepository(BookingUnit, 'postgres')
    private readonly bookingUnitsRepo: Repository<BookingUnit>,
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

  async updateFrontDeskBookingStatus(dto: UpdateBookingUnitStatusDto) {
    this.logger.log(
      'Attempting to update front desk booking status...',
      this.context,
      {
        dto,
      },
    );

    const { items: updatedUnits, historyRecords } =
      await this.bookingStatusService.updateBookingUnitStatus(dto);

    this.logger.log('Updated booking(s) status successfully', this.context, {
      dataCount: updatedUnits?.length,
    });

    if (
      (dto.bookingUnitStatus === BookingStatusEnum.CHECKED_IN ||
        dto.bookingUnitStatus === BookingStatusEnum.CHECKED_OUT) &&
      updatedUnits?.length
    ) {
      this.persistFrontDeskStatusSideEffects(
        dto.bookingUnitStatus,
        updatedUnits,
        dto.bookingUnitIds,
        dto.userId,
        historyRecords,
      ).catch((error) => {
        this.logger.error(
          `Failed to send ${dto.bookingUnitStatus === BookingStatusEnum.CHECKED_IN ? 'checked-in' : 'checked-out'} notifications`,
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            bookingUnitIds: dto.bookingUnitIds,
            status: dto.bookingUnitStatus,
          },
        );
      });
    }

    return {
      success: true,
      message: 'Updated booking(s) status successfully',
      data: updatedUnits,
    };
  }

  private async validateFrontDeskStatusUpdate(
    dto: UpdateBookingUnitStatusDto,
  ): Promise<void> {
    const requiresWaiverCheck =
      dto.bookingUnitStatus === BookingStatusEnum.CHECKED_IN;
    const requiresFullPaymentCheck =
      dto.bookingUnitStatus === BookingStatusEnum.CHECKED_IN ||
      dto.bookingUnitStatus === BookingStatusEnum.CHECKED_OUT;

    if (!requiresWaiverCheck && !requiresFullPaymentCheck) {
      return;
    }

    const bookingUnits = await this.bookingUnitsRepo
      .createQueryBuilder('bu')
      .leftJoinAndSelect('bu.booking', 'b')
      .leftJoinAndSelect('b.payments', 'pay')
      .leftJoinAndSelect('bu.guests', 'guests')
      .where('bu.bookingUnitId IN (:...ids)', { ids: dto.bookingUnitIds })
      .andWhere('b.isActive = true')
      .getMany();

    const validatedPaymentBookings = new Set<string>();

    for (const bookingUnit of bookingUnits) {
      const booking = bookingUnit.booking;
      if (!booking) {
        continue;
      }

      const bookingCode = booking.bookingCode ?? 'Unknown';

      if (
        requiresFullPaymentCheck &&
        !validatedPaymentBookings.has(booking.bookingId)
      ) {
        this.assertFullPaymentCompleted(booking, bookingCode);
        validatedPaymentBookings.add(booking.bookingId);
      }

      if (requiresWaiverCheck) {
        this.assertWaiverSigned(bookingUnit, bookingCode);
      }
    }
  }

  private assertWaiverSigned(
    bookingUnit: BookingUnit,
    bookingCode: string,
  ): void {
    const activeGuests = collectActiveBookingGuests([
      { guests: bookingUnit.guests },
    ]);

    if (activeGuests.length === 0) {
      return;
    }

    const hasUnsignedGuest = activeGuests.some(
      (guest) => guest.waiverSigned !== true,
    );

    if (hasUnsignedGuest) {
      throw new BadRequestException(
        `Required sign waiver for booking '${bookingCode}'.`,
      );
    }
  }

  private assertFullPaymentCompleted(
    booking: Booking,
    bookingCode: string,
  ): void {
    const totalAmount = Number(booking.totalAmount ?? 0);
    const paidAmount =
      booking.payments
        ?.filter(
          (payment) =>
            payment.status === PaymentStatusEnum.COMPLETED &&
            payment.isActive !== false,
        )
        .reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0) ?? 0;
    const pendingAmount = Math.max(totalAmount - paidAmount, 0);

    if (pendingAmount > 0) {
      throw new BadRequestException(
        `Full payment is required for booking '${bookingCode}'. Partial payment is not allowed.`,
      );
    }
  }

  /**
   * Sends guest + admin emails on front-desk check-in or check-out and
   * persists the audit trail on the related booking history rows.
   */
  private async persistFrontDeskStatusSideEffects(
    status: BookingStatusEnum.CHECKED_IN | BookingStatusEnum.CHECKED_OUT,
    updatedUnits: BookingUnit[],
    unitIds: string[],
    staffUserId: string | undefined,
    historyRecords: BookingHistorySideEffectRecord[],
  ): Promise<void> {
    const isCheckIn = status === BookingStatusEnum.CHECKED_IN;
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;

    const staffDisplayName = await (
      this.bookingStatusService as BookingStatusRepo & {
        resolveStaffDisplayName(userId?: string): Promise<string>;
      }
    ).resolveStaffDisplayName(staffUserId);

    const actionAt = new Date();

    const adminEmailsRaw =
      this.config.get<string>('FRONT_DESK_ADMIN_EMAIL') ||
      this.config.get<string>('ADMIN_EMAIL') ||
      concernConfig.adminEmail ||
      '';
    const adminEmails = String(adminEmailsRaw)
      .split(/[;,]/g)
      .map((e) => e.trim())
      .filter(Boolean);

    const idSet = new Set(unitIds.map(String));
    const byBookingId = new Map<string, BookingUnit[]>();

    for (const bu of updatedUnits) {
      const bookingId = String(bu.bookingId || bu.booking?.bookingId || '');
      if (!bookingId) continue;
      const list = byBookingId.get(bookingId) || [];
      list.push(bu);
      byBookingId.set(bookingId, list);
    }

    for (const [bookingId] of byBookingId) {
      const historyIdsForBooking = historyRecords
        .filter((record) => String(record.bookingId) === bookingId)
        .map((record) => record.historyId);

      await this.bookingHistorySharedRepo.persistPostChangeActionsForMany(
        historyIdsForBooking,
        () =>
          this.collectFrontDeskStatusPostChangeActions({
            bookingId,
            status,
            isCheckIn,
            unitIds,
            idSet,
            staffDisplayName,
            actionAt,
            adminEmails,
            notificationServiceUrl,
          }),
      );
    }
  }

  private async collectFrontDeskStatusPostChangeActions(params: {
    bookingId: string;
    status: BookingStatusEnum.CHECKED_IN | BookingStatusEnum.CHECKED_OUT;
    isCheckIn: boolean;
    unitIds: string[];
    idSet: Set<string>;
    staffDisplayName: string;
    actionAt: Date;
    adminEmails: string[];
    notificationServiceUrl: string;
  }): Promise<PostChangeActionEntry[]> {
    const {
      bookingId,
      status,
      isCheckIn,
      unitIds,
      idSet,
      staffDisplayName,
      actionAt,
      adminEmails,
      notificationServiceUrl,
    } = params;

    let bookingDetail: Awaited<ReturnType<BookingsRepo['getBookingDetail']>>;
    try {
      bookingDetail = await this.bookingsRepo.getBookingDetail(bookingId);
    } catch (error) {
      this.logger.warn(
        `Could not load booking detail for ${isCheckIn ? 'check-in' : 'check-out'} email`,
        this.context,
        {
          bookingId,
          error: error instanceof Error ? error.message : String(error),
        },
      );
      return [];
    }

    const guestEmail = String(bookingDetail.guest?.email || '').trim();
    const guestActionKey = isCheckIn
      ? PostChangeAction.GUEST_CHECKIN
      : PostChangeAction.GUEST_CHECKOUT;
    const adminActionKey = isCheckIn
      ? PostChangeAction.ADMIN_CHECKIN
      : PostChangeAction.ADMIN_CHECKOUT;

    const statusUnits: CheckedInEmailUnit[] = (bookingDetail.units || [])
      .filter((u) => idSet.has(String(u.bookingUnitId)))
      .map((u) => ({
        bookingUnitId: u.bookingUnitId,
        guestsCount: u.guestsCount,
        quantity: u.quantity,
        lockCode: u.lockCode,
        attribute: u.attribute,
        policySnapshot: u.policySnapshot,
        product: u.product,
        unit: u.unit ?? undefined,
        productImages: (
          u as { productImages?: CheckedInEmailUnit['productImages'] }
        ).productImages,
      }));

    if (!statusUnits.length) {
      this.logger.warn(
        `No matching units for ${isCheckIn ? 'check-in' : 'check-out'} email after booking detail load`,
        this.context,
        { bookingId, unitIds },
      );
      return [];
    }

    const guestFirstName =
      String(bookingDetail.guest?.firstName || '').trim() ||
      guestEmail.split('@')[0] ||
      'Guest';
    const guestName =
      [bookingDetail.guest?.firstName, bookingDetail.guest?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() || guestFirstName;

    const bookingCode = String(
      bookingDetail.bookingCode || bookingDetail.bookingId || '',
    );

    const templateKeywords = {
      ...getEmailTemplateKeywordDefaults(this.config),
      guestName,
      guestFirstName,
      guestEmail: guestEmail || '—',
      bookingCode,
      bookingStatus: status,
      unitCount: String(statusUnits.length),
      supportPhone:
        this.config.get<string>('SUPPORT_PHONE') ||
        this.config.get<string>('SUPPORT_PHONE_NO') ||
        '+1 (888) 660-4620',
      checkedInBy: staffDisplayName,
      checkedOutBy: staffDisplayName,
      checkedInAt: actionAt.toISOString(),
      checkedOutAt: actionAt.toISOString(),
    };

    const guestSubject = isCheckIn
      ? `Checked In Successfully - Booking #${bookingCode}`
      : `Thank You For Your Stay - Booking #${bookingCode}`;

    const guestHtml = isCheckIn
      ? buildGuestCheckedInEmailHtml(
          this.config,
          statusUnits,
          guestFirstName,
          actionAt,
        )
      : buildGuestCheckedOutEmailHtml(this.config, guestFirstName, bookingCode);

    const guestAction = await sendEmailPostChangeAction({
      action: guestActionKey,
      recipient: guestEmail,
      notificationServiceUrl,
      skipReason: guestEmail ? null : 'Guest email not found',
      payload: {
        to: [guestEmail],
        bcc: concernConfig.notificationBcc,
        type: 'EMAIL',
        subject: guestSubject,
        content: guestHtml,
        keywords: templateKeywords,
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.CLIENT,
        attachments: [],
      },
    });

    const unitLabels = statusUnits
      .map((u) => {
        const code = String(u?.unit?.unitCode || u?.unit?.name || '').trim();
        return code || 'Unit';
      })
      .join(', ');

    const adminSubject = isCheckIn
      ? `Guest Checked In - ${guestName} · Booking #${bookingCode}`
      : `Guest Checked Out - ${guestName} · Booking #${bookingCode}`;

    const adminHtml = isCheckIn
      ? buildGuestCheckedInAdminEmailHtml(
          this.config,
          bookingDetail,
          statusUnits,
          staffDisplayName,
          actionAt,
        )
      : buildGuestCheckedOutAdminEmailHtml(
          this.config,
          bookingDetail,
          statusUnits,
          staffDisplayName,
          actionAt,
        );

    const adminAction = await sendEmailPostChangeAction({
      action: adminActionKey,
      recipient: adminEmails[0] || null,
      notificationServiceUrl,
      skipReason: adminEmails.length ? null : 'Admin email not configured',
      payload: {
        to: adminEmails,
        bcc: concernConfig.notificationBcc,
        type: 'EMAIL',
        subject: adminSubject,
        content: adminHtml,
        keywords: {
          ...templateKeywords,
          units: unitLabels,
        },
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.ADMIN,
        attachments: [],
      },
    });

    return [guestAction, adminAction];
  }

  // ====== Export arrivals data ======
  async getArrivalBookingsExportData(dto: FindArrivalBookingsDto) {
    this.logger.log('Attempting to find arrival bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getArrivalBookings(
      this.toExportQuery(dto),
    );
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
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.getArrivalBookingsExportData(query),
    });

    return payload;
  }

  // ====== Export departures data ======
  async getDepartureBookingsExportData(dto: FindDepartureBookingsDto) {
    this.logger.log('Attempting to find departure bookings...', this.context, {
      dto,
    });

    const result = await this.bookingFrontDeskService.getDepartureBookings(
      this.toExportQuery(dto),
    );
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
    query: FindDepartureBookingsDto,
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
      exportedByStaffId: body?.exportedByStaffId,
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

    const result = await this.bookingFrontDeskService.getWhoIsInTheParkBookings(
      this.toExportQuery(dto),
    );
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
    query: FindWhoIsInTheParkBookingsDto,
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
      exportedByStaffId: body?.exportedByStaffId,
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
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix,
      title,
    };
  }

  // ====== Helpers data ======

  private toExportQuery<T extends FindFrontDeskBookingsBaseDto>(dto: T): T {
    return toFrontDeskExportQuery(dto);
  }

  private getBookingExportData(bookingUnitsData: FrontDeskBookingUnitRow[]) {
    const cleanedData: BookingExportData[] = [];

    for (const bookingUnit of bookingUnitsData) {
      const booking = bookingUnit.booking;

      // Booking meta data
      const bookingCode = booking.bookingCode;
      const status: BookingStatusEnum = bookingUnit.status;

      // Guest related data from booking_guests on the unit
      const primaryGuest = pickPrimaryBookingGuest(bookingUnit.guests);
      const guestFirstName = primaryGuest?.firstName;
      const guestLastName = primaryGuest?.lastName;
      const guestEmail = primaryGuest?.email;
      const guestMobile = primaryGuest?.phone;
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
        bookingStatus: status,
        waiverSigned: isBookingUnitWaiverSigned(bookingUnit.guests),
        guest: joinBy(guestValues),
        email: guestEmail ?? undefined,
        mobile: guestMobile ?? undefined,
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
