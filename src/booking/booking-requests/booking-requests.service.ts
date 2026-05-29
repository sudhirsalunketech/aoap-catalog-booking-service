import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  AdminCreateNormalBookingRequestDto,
  AdminUpdateNormalBookingRequestDto,
  BookingRequest,
  BookingRequestListFilterDto,
  BookingRequestRaiseType,
  BookingRequestType,
  BookingRequestsRepo,
  BookingsRepo,
  CreateBookingRequestDto,
  CreateBookingRequestNestedDto,
  CreateOrUpdateSpecialRequestBodyDto,
  Guest,
  GuestsRepo,
  NotificationSendTypeEnum,
  UpdateBookingRequestNestedDto,
  WinstonLogger,
  validateBookingIdParam,
  validateBookingIdMatchesRequest,
  validateBookingRequestIdParam,
  validateBookingRequestListFilters,
  validateBookingCodeParam,
  validateBookingRequestStatusTransition,
  validateCreateSpecialRequestPayload,
  validateUpdateSpecialRequestPayload,
  validateUpdateNormalRequestPayload,
} from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  buildGuestUpdateAdminEmailHtml,
  buildGuestUpdateClientEmailHtml,
  buildSpecialRequestAdminEmailHtml,
  buildSpecialRequestClientEmailHtml,
  isNormalBookingRequest,
} from './special-request-submit-email';

@Injectable()
export class BookingRequestsService {
  private readonly context = BookingRequestsService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly bookingRequestsRepo: BookingRequestsRepo,
    private readonly bookingsRepo: BookingsRepo,
    private readonly guestsRepo: GuestsRepo,
    private readonly config: ConfigService,
  ) {}

  /**
   * Create special request (`booking_request_master`, type SPECIAL, status PENDING).
   */
  async create(
    dto: CreateBookingRequestNestedDto,
    authenticatedGuestId: string,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Creating special booking request', this.context, dto);

    const bookingId = validateBookingIdParam(dto.bookingId);
    validateCreateSpecialRequestPayload(dto.bookingRequest);

    await this.bookingRequestsRepo.assertBookingBelongsToGuest(
      bookingId,
      authenticatedGuestId,
    );

    const special = dto.bookingRequest;

    const requestData: CreateBookingRequestDto = {
      bookingId,
      bookingRequestSubject: 'Special Request',
      bookingRequestMessage:
        special.specialRequestMemorableStay ||
        'Special request submitted by guest',
      bookingRequestRaiseType: BookingRequestRaiseType.GUEST,
      specialRequestEarlyArrival: special.specialRequestEarlyArrival,
      specialRequestSpecialOccasion: special.specialRequestSpecialOccasion,
      specialRequestDietary: special.specialRequestDietary,
      specialRequestIataNumber: special.specialRequestIataNumber,
      specialRequestEstimatedArrival: special.specialRequestEstimatedArrival,
      specialRequestEstimatedArrivalTime:
        special.specialRequestEstimatedArrivalTime,
      specialRequestMemorableStay: special.specialRequestMemorableStay,
    };

    const bookingRequest =
      await this.bookingRequestsRepo.createSpecialBookingRequest(requestData);

    this.logger.log(
      `Special booking request created: ${bookingRequest.bookingRequestId}`,
      this.context,
    );

    this.sendBookingRequestSubmitNotifications(bookingRequest, {
      memorableStayRequest: special.specialRequestMemorableStay,
      estimatedArrivalTimeText: special.specialRequestEstimatedArrivalTime,
    }).catch((error) =>
      this.logger.warn(
        'Failed to send special booking request notifications',
        this.context,
        { error: (error as Error)?.message },
      ),
    );

    return {
      success: true,
      data: bookingRequest,
      message: 'Special booking request created successfully',
    };
  }

  async findAll(
    filters: BookingRequestListFilterDto,
    authenticatedGuestId: string,
  ): Promise<{
    data: BookingRequest[];
    total: number;
    page: number;
    limit: number;
  }> {
    this.logger.log('Listing special booking requests', this.context, {
      ...filters,
      guestId: authenticatedGuestId,
    });

    if (
      filters.guestId &&
      String(filters.guestId).trim() !== String(authenticatedGuestId)
    ) {
      throw new ForbiddenException(
        'guestId query parameter must match the authenticated guest.',
      );
    }

    validateBookingRequestListFilters({
      ...filters,
      guestId: authenticatedGuestId,
    });

    return this.bookingRequestsRepo.getBookingRequests({
      ...filters,
      guestId: authenticatedGuestId,
      ...(filters.bookingRequestType
        ? { bookingRequestType: filters.bookingRequestType }
        : {}),
    });
  }

  /**
   * Guest account update request (NORMAL) — subject + message by booking code.
   */
  async createGuestUpdate(
    dto: CreateOrUpdateSpecialRequestBodyDto,
    authenticatedGuestId: string,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Creating guest update booking request', this.context, {
      bookingCode: dto.bookingCode,
      guestId: authenticatedGuestId,
    });

    const row = await this.bookingRequestsRepo.createGuestUpdateRequest(
      dto.bookingCode,
      dto.subject,
      dto.message,
      authenticatedGuestId,
    );

    this.logger.log(
      `Guest update booking request created: ${row.bookingRequestId}`,
      this.context,
    );

    this.sendBookingRequestSubmitNotifications(row).catch((error) =>
      this.logger.warn(
        'Failed to send guest update booking request notifications',
        this.context,
        { error: (error as Error)?.message },
      ),
    );

    return {
      success: true,
      data: row,
      message: 'Request submitted successfully',
    };
  }

  async findByBookingCode(
    bookingCode: string,
    authenticatedGuestId: string,
    requestType?: BookingRequestType,
  ): Promise<{
    bookingId: string;
    bookingCode: string;
    data: BookingRequest[];
    total: number;
  }> {
    const code = validateBookingCodeParam(bookingCode);
    this.logger.log('Finding booking requests by booking code', this.context, {
      bookingCode: code,
      guestId: authenticatedGuestId,
      requestType,
    });

    const result =
      await this.bookingRequestsRepo.getBookingRequestsByBookingCodeForGuest(
        code,
        authenticatedGuestId,
        requestType,
      );

    return {
      ...result,
      total: result.data.length,
    };
  }

  async findOne(
    id: string,
    authenticatedGuestId: string,
  ): Promise<BookingRequest> {
    const requestId = validateBookingRequestIdParam(id);
    this.logger.log('Finding special booking request by ID', this.context, {
      id: requestId,
      guestId: authenticatedGuestId,
    });
    return this.bookingRequestsRepo.getSpecialBookingRequestByIdForGuest(
      requestId,
      authenticatedGuestId,
    );
  }

  async update(
    id: string,
    dto: UpdateBookingRequestNestedDto,
    authenticatedGuestId: string,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Updating special booking request', this.context, {
      id,
      dto,
    });

    const requestId = validateBookingRequestIdParam(id);
    const bookingId = validateBookingIdParam(dto.bookingId);
    validateUpdateSpecialRequestPayload(dto.bookingRequest);

    await this.bookingRequestsRepo.assertBookingBelongsToGuest(
      bookingId,
      authenticatedGuestId,
    );

    const existing =
      await this.bookingRequestsRepo.getSpecialBookingRequestByIdForGuest(
        requestId,
        authenticatedGuestId,
      );

    validateBookingIdMatchesRequest(bookingId, existing.bookingId);

    validateBookingRequestStatusTransition(
      existing.bookingRequestStatus,
      dto.bookingRequest.bookingRequestStatus,
    );

    const updatedRequest =
      await this.bookingRequestsRepo.updateSpecialBookingRequest(
        requestId,
        dto.bookingRequest,
      );

    return {
      success: true,
      data: updatedRequest,
      message: 'Special booking request updated successfully',
    };
  }

  async remove(
    id: string,
    authenticatedGuestId: string,
  ): Promise<{ success: boolean; message: string }> {
    const requestId = validateBookingRequestIdParam(id);
    this.logger.warn('Deleting special booking request', this.context, {
      id: requestId,
      guestId: authenticatedGuestId,
    });
    await this.bookingRequestsRepo.getSpecialBookingRequestByIdForGuest(
      requestId,
      authenticatedGuestId,
    );
    await this.bookingRequestsRepo.deleteSpecialBookingRequest(requestId);
    return {
      success: true,
      message: 'Special booking request deleted successfully',
    };
  }

  // --- Admin / staff APIs (no guest ownership check) ---

  async createForStaff(
    dto: CreateBookingRequestNestedDto,
    staffId?: string,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Admin creating special booking request', this.context, {
      bookingId: dto.bookingId,
      staffId,
    });

    const bookingId = validateBookingIdParam(dto.bookingId);
    validateCreateSpecialRequestPayload(dto.bookingRequest);

    const special = dto.bookingRequest;
    const requestData: CreateBookingRequestDto = {
      bookingId,
      bookingRequestSubject: 'Special Request',
      bookingRequestMessage:
        special.specialRequestMemorableStay ||
        'Special request submitted by staff',
      bookingRequestRaiseType: BookingRequestRaiseType.STAFF,
      bookingRequestRaiseBy: staffId,
      specialRequestEarlyArrival: special.specialRequestEarlyArrival,
      specialRequestSpecialOccasion: special.specialRequestSpecialOccasion,
      specialRequestDietary: special.specialRequestDietary,
      specialRequestIataNumber: special.specialRequestIataNumber,
      specialRequestEstimatedArrival: special.specialRequestEstimatedArrival,
      specialRequestEstimatedArrivalTime:
        special.specialRequestEstimatedArrivalTime,
      specialRequestMemorableStay: special.specialRequestMemorableStay,
    };

    const bookingRequest =
      await this.bookingRequestsRepo.createSpecialBookingRequest(requestData);

    this.sendBookingRequestSubmitNotifications(bookingRequest, {
      memorableStayRequest: special.specialRequestMemorableStay,
      estimatedArrivalTimeText: special.specialRequestEstimatedArrivalTime,
    }).catch((error) =>
      this.logger.warn(
        'Failed to send admin special booking request notifications',
        this.context,
        { error: (error as Error)?.message },
      ),
    );

    return {
      success: true,
      data: bookingRequest,
      message: 'Special booking request created successfully',
    };
  }

  async createNormalForStaff(
    dto: AdminCreateNormalBookingRequestDto,
    staffId?: string,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    this.logger.log('Admin creating normal booking request', this.context, {
      bookingId: dto.bookingId,
      staffId,
    });

    const bookingId = validateBookingIdParam(dto.bookingId);
    const row = await this.bookingRequestsRepo.createStaffNormalBookingRequest(
      bookingId,
      dto.subject,
      dto.message,
      staffId,
    );

    this.sendBookingRequestSubmitNotifications(row).catch((error) =>
      this.logger.warn(
        'Failed to send admin normal booking request notifications',
        this.context,
        { error: (error as Error)?.message },
      ),
    );

    return {
      success: true,
      data: row,
      message: 'Booking request created successfully',
    };
  }

  async findAllForAdmin(filters: BookingRequestListFilterDto): Promise<{
    data: BookingRequest[];
    total: number;
    page: number;
    limit: number;
  }> {
    validateBookingRequestListFilters(filters);
    return this.bookingRequestsRepo.getBookingRequests(filters);
  }

  async findByBookingCodeForAdmin(
    bookingCode: string,
    requestType?: BookingRequestType,
  ): Promise<{
    bookingId: string;
    bookingCode: string;
    data: BookingRequest[];
    total: number;
  }> {
    const result =
      await this.bookingRequestsRepo.getBookingRequestsByBookingCode(
        bookingCode,
        requestType,
      );
    return { ...result, total: result.data.length };
  }

  async findOneForAdmin(id: string): Promise<BookingRequest> {
    const requestId = validateBookingRequestIdParam(id);
    return this.bookingRequestsRepo.getSpecialBookingRequestById(requestId);
  }

  async updateForAdmin(
    id: string,
    dto: UpdateBookingRequestNestedDto,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    const requestId = validateBookingRequestIdParam(id);
    const bookingId = validateBookingIdParam(dto.bookingId);
    validateUpdateSpecialRequestPayload(dto.bookingRequest);

    const existing =
      await this.bookingRequestsRepo.getSpecialBookingRequestById(requestId);

    validateBookingIdMatchesRequest(bookingId, existing.bookingId);

    validateBookingRequestStatusTransition(
      existing.bookingRequestStatus,
      dto.bookingRequest.bookingRequestStatus,
    );

    const updatedRequest =
      await this.bookingRequestsRepo.updateSpecialBookingRequest(
        requestId,
        dto.bookingRequest,
      );

    return {
      success: true,
      data: updatedRequest,
      message: 'Special booking request updated successfully',
    };
  }

  async removeForAdmin(
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    const requestId = validateBookingRequestIdParam(id);
    await this.bookingRequestsRepo.getSpecialBookingRequestById(requestId);
    await this.bookingRequestsRepo.deleteSpecialBookingRequest(requestId);
    return {
      success: true,
      message: 'Special booking request deleted successfully',
    };
  }

  async findAllNormalForAdmin(filters: BookingRequestListFilterDto): Promise<{
    data: BookingRequest[];
    total: number;
    page: number;
    limit: number;
  }> {
    return this.findAllForAdmin({
      ...filters,
      bookingRequestType: BookingRequestType.NORMAL,
    });
  }

  async findByBookingCodeNormalForAdmin(bookingCode: string): Promise<{
    bookingId: string;
    bookingCode: string;
    data: BookingRequest[];
    total: number;
  }> {
    return this.findByBookingCodeForAdmin(
      bookingCode,
      BookingRequestType.NORMAL,
    );
  }

  async findOneNormalForAdmin(id: string): Promise<BookingRequest> {
    const requestId = validateBookingRequestIdParam(id);
    return this.bookingRequestsRepo.getNormalBookingRequestById(requestId);
  }

  async updateNormalForAdmin(
    id: string,
    dto: AdminUpdateNormalBookingRequestDto,
  ): Promise<{
    success: boolean;
    data: BookingRequest;
    message: string;
  }> {
    const requestId = validateBookingRequestIdParam(id);
    const bookingId = validateBookingIdParam(dto.bookingId);
    validateUpdateNormalRequestPayload(dto);

    const existing =
      await this.bookingRequestsRepo.getNormalBookingRequestById(requestId);

    validateBookingIdMatchesRequest(bookingId, existing.bookingId);

    validateBookingRequestStatusTransition(
      existing.bookingRequestStatus,
      dto.bookingRequestStatus,
    );

    const updatedRequest =
      await this.bookingRequestsRepo.updateNormalBookingRequest(requestId, {
        subject: dto.subject,
        message: dto.message,
        bookingRequestStatus: dto.bookingRequestStatus,
      });

    return {
      success: true,
      data: updatedRequest,
      message: 'Normal booking request updated successfully',
    };
  }

  async removeNormalForAdmin(
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    const requestId = validateBookingRequestIdParam(id);
    await this.bookingRequestsRepo.getNormalBookingRequestById(requestId);
    await this.bookingRequestsRepo.deleteNormalBookingRequest(requestId);
    return {
      success: true,
      message: 'Normal booking request deleted successfully',
    };
  }

  private async sendBookingRequestSubmitNotifications(
    bookingRequest: BookingRequest,
    extras?: {
      memorableStayRequest?: string;
      estimatedArrivalTimeText?: string;
    },
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';
    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || 'admin@example.com';

    const { guestId, bookingCode } =
      await this.bookingRequestsRepo.getBookingGuestIdAndCode(
        bookingRequest.bookingId,
      );

    let guestEmail: string | null = null;
    let guest: Guest | null = null;
    if (guestId) {
      guest = await this.guestsRepo.validateUserById(guestId);
      if (guest?.email) {
        guestEmail = guest.email;
      }
    }

    const submittedAt = bookingRequest.createdAt
      ? new Date(bookingRequest.createdAt).toLocaleString('en-US', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      : new Date().toLocaleString('en-US');

    let bookingDetail: Record<string, unknown> | null = null;

    try {
      bookingDetail = (await this.bookingsRepo.getBookingDetail(
        String(bookingRequest.bookingId),
      )) as unknown as Record<string, unknown>;
    } catch (err) {
      this.logger.warn(
        'Could not load booking detail for special-request email',
        this.context,
        { bookingId: bookingRequest.bookingId, error: (err as Error)?.message },
      );
      bookingDetail = {
        bookingId: bookingRequest.bookingId,
        bookingCode: bookingCode || '',
      };
    }

    if (bookingDetail && bookingCode) {
      const existing = String(bookingDetail.bookingCode ?? '').trim();
      if (!existing) {
        bookingDetail.bookingCode = bookingCode;
      }
    }

    const emailExtras = {
      memorableStayRequest: extras?.memorableStayRequest,
      estimatedArrivalTimeText: extras?.estimatedArrivalTimeText,
      submittedAt,
      guestEmail: guestEmail || undefined,
    };

    const isNormal = isNormalBookingRequest(bookingRequest);

    const clientHtml = isNormal
      ? buildGuestUpdateClientEmailHtml(
          this.config,
          bookingDetail,
          guest,
          bookingRequest,
          { submittedAt },
        )
      : buildSpecialRequestClientEmailHtml(
          this.config,
          bookingDetail,
          guest,
          bookingRequest,
          emailExtras,
        );
    const adminHtml = isNormal
      ? buildGuestUpdateAdminEmailHtml(
          this.config,
          bookingDetail,
          guest,
          bookingRequest,
          emailExtras,
        )
      : buildSpecialRequestAdminEmailHtml(
          this.config,
          bookingDetail,
          guest,
          bookingRequest,
          emailExtras,
        );

    const adminSubject = isNormal
      ? `New booking request #${bookingRequest.bookingRequestId} — ${bookingCode || 'booking'}`
      : `New booking special request #${bookingRequest.bookingRequestId} — ${bookingCode || 'booking'}`;
    const clientSubject = isNormal
      ? 'We have received your request submission'
      : 'We have received your special request submission';

    const baseHeaders = {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    };

    const tasks: Promise<unknown>[] = [];

    if (guestEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [guestEmail],
            type: 'EMAIL',
            subject: clientSubject,
            content: clientHtml,
            keywords: {},
            withGeneralTemplate: false,
            sendNotificationTo: NotificationSendTypeEnum.CLIENT,
          },
          baseHeaders,
        ),
      );
    }

    if (adminEmail) {
      tasks.push(
        axios.post(
          `${notificationServiceUrl}/api/notification/send`,
          {
            to: [adminEmail],
            type: 'EMAIL',
            subject: adminSubject,
            content: adminHtml,
            keywords: {},
            withGeneralTemplate: false,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
          },
          baseHeaders,
        ),
      );
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }
}
