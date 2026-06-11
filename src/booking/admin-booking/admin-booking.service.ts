import { InvoicePdfHelper } from '@/common/pdf/invoice-pdf.helper';
import { concernConfig } from '@/config/config';
import {
  AdminBookingCheckGuestDto,
  AdminBookingGuestDto,
  AdminBookingGuestResponseDto,
  AdminCreateBookingDto,
  AdminUpdateBookingDto,
  Booking,
  BookingDetailsRepo,
  BookingsRepo,
  BookingStatusEnum,
  CancelBookingDto,
  CartRepo,
  Guest,
  GuestProfile,
  GuestsRepo,
  NotificationSendTypeEnum,
  S3Service,
  SendBookingDetailsDto,
  UpdateBookingStatusDto,
  UserBookingListFilterDto,
  UserBookingSummaryDto,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // UsersServiceRepo,
  WinstonLogger,
  CreateAdminHoldBookingDto,
  BookingAdminHoldRepo,
  BookingRequestsRepo,
  BookingStatusRepo,
  BookingHistoryRepo,
  FindBookingHistoryDto,
  DeleteAdminHoldBookingDto,
  getLineItemsForPetFeeLabel,
  buildPetFeeLineLabelFromTotal,
  getPetFeeAmount,
  getTaxAmount,
  assertValidStayDateRange,
  buildBookingInvoiceFilename,
  buildBookingInvoiceNumber,
  buildBookingInvoiceS3Key,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import fs from 'fs';
import { DeepPartial } from 'typeorm';

import {
  resolveCancelledByLabel,
  sendBookingCancellationSlackNotificationInBackground,
  sendBookingSlackNotificationInBackground,
  type BookingDetailLike,
} from '@/common/notifications/booking-slack-notification.helper';
import { getEmailTemplateKeywordDefaults } from '../admin-front-desk/email-template-keywords.util';
import {
  buildAdminBookingCancellationEmailHtml,
  buildAdminBookingPaymentDetailsHtml,
  buildGuestBookingCancellationEmailHtml,
  isBookingPartiallyPaid,
  resolveBookingPaymentTotals,
} from './booking-email-shared';
import { buildGuestBookingConfirmationEmailHtml } from './guest-booking-confirmation-email';

@Injectable()
export class AdminBookingService {
  private readonly context = AdminBookingService.name;
  private readonly adminEmail: string;
  private readonly notificationBcc: string;
  private readonly notificationServiceUrl: string;

  constructor(
    private readonly guestsRepo: GuestsRepo,
    private readonly bookingsRepo: BookingsRepo,
    private readonly bookingDetailsRepo: BookingDetailsRepo,
    private readonly s3: S3Service,
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // private readonly staffRepo: UsersServiceRepo,
    private readonly logger: WinstonLogger,
    private readonly config: ConfigService,
    private readonly cartRepo: CartRepo,
    private readonly bookingAdminHoldRepo: BookingAdminHoldRepo,
    private readonly bookingRequestsRepo: BookingRequestsRepo,
    private readonly bookingStatusService: BookingStatusRepo,
    private readonly bookingHistoryRepo: BookingHistoryRepo,
  ) {
    this.adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || concernConfig.adminEmail;
    this.notificationBcc =
      this.config.get<string>('NOTIFICATION_BCC') ||
      'suhail@odyssey-resorts.com';
    this.notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') ||
      concernConfig.notificationServiceUrl;
  }

  /**
   * Get admin dashboard summary: total active guests and total active bookings
   */
  async getDashboardSummary(): Promise<{
    totalGuests: number;
    totalBookings: number;
  }> {
    const [totalGuests, totalBookings] = await Promise.all([
      this.guestsRepo.getTotalGuests(),
      this.bookingsRepo.getTotalBookings(),
    ]);

    this.logger.log('Fetched admin dashboard summary', this.context, {
      totalGuests,
      totalBookings,
    });

    return {
      totalGuests,
      totalBookings,
    };
  }

  /**
   * Check if guest exists by email or mobile and return guest with past/active bookings
   * @param dto - AdminBookingCheckGuestDto containing email or mobile
   * @returns Guest data with profile and past/active bookings if found; otherwise guest null with empty bookings
   */
  async checkGuest(dto: AdminBookingCheckGuestDto): Promise<{
    guest: Guest | null;
    pastBookings: UserBookingSummaryDto[];
    activeBookings: UserBookingSummaryDto[];
  }> {
    if (!dto.email && !dto.mobile) {
      throw new BadRequestException(
        'Either email or mobile must be provided to check guest',
      );
    }

    this.logger.log(
      'Checking guest existence for admin booking',
      this.context,
      { email: dto.email, mobile: dto.mobile },
    );

    const guest = await this.guestsRepo.getGuestWithProfileForAdminBooking(
      dto.email,
      dto.mobile,
    );

    let pastBookings: UserBookingSummaryDto[] = [];
    let activeBookings: UserBookingSummaryDto[] = [];

    if (guest) {
      this.logger.log('Guest found for admin booking', this.context, {
        guestId: guest.guestId,
        email: guest.email,
        mobile: guest.mobile,
      });

      try {
        const bookingList = await this.bookingsRepo.getUserBookings(
          guest.guestId,
        );
        pastBookings = (bookingList.past ?? []).map((b) =>
          this.sanitizeBookingSummaryForCheckGuest(b),
        );
        activeBookings = (bookingList.active ?? []).map((b) =>
          this.sanitizeBookingSummaryForCheckGuest(b),
        );
        this.logger.log(
          'Fetched guest bookings for check-guest',
          this.context,
          {
            guestId: guest.guestId,
            pastCount: pastBookings.length,
            activeCount: activeBookings.length,
          },
        );
      } catch (err) {
        this.logger.warn(
          'Failed to fetch guest bookings for check-guest',
          this.context,
          {
            guestId: guest.guestId,
            error: err instanceof Error ? err.message : String(err),
          },
        );
      }
    } else {
      this.logger.log('Guest not found for admin booking', this.context, {
        email: dto.email,
        mobile: dto.mobile,
      });
    }

    return {
      guest,
      pastBookings,
      activeBookings,
    };
  }

  /**
   * All booking summaries for a guest (active, upcoming, past) for admin panel.
   */
  async getGuestBookingsSummary(
    guestId: string,
    filters?: UserBookingListFilterDto,
  ): Promise<{
    success: true;
    message: string;
    guest: {
      guestId: string;
      email: string | null;
      mobile: string | null;
      firstName: string | null;
      lastName: string | null;
      gender: string | null;
      dob: string | null;
      profilePicUrl: string | null;
      status: 'Active' | 'Inactive';
      isActive: boolean;
      isRegistered: boolean;
      isEmailVerified: boolean;
      isMobileVerified: boolean;
      address: {
        addressLine1: string | null;
        addressLine2: string | null;
        city: string | null;
        state: string | null;
        country: string | null;
        postalCode: string | null;
      };
    };
    spendAndCredits: {
      totalSpend: number;
      availableCredits: number;
      currency: string;
    };
    bookingRequests: Array<{
      bookingRequestId: string;
      bookingId: string;
      bookingCode: string | null;
      bookingRequestSubject: string;
      bookingRequestMessage: string | null;
      bookingRequestStatus: string;
      bookingRequestType: string;
      bookingRequestRaiseType: string;
      createdAt: string;
      updatedAt: string;
    }>;
    data: {
      activeBookings: UserBookingSummaryDto[];
      upcomingBookings: UserBookingSummaryDto[];
      pastBookings: UserBookingSummaryDto[];
    };
    summary: {
      activeCount: number;
      upcomingCount: number;
      pastCount: number;
      totalCount: number;
      bookingRequestsCount: number;
    };
  }> {
    const normalizedGuestId = String(guestId ?? '').trim();
    if (!normalizedGuestId) {
      throw new BadRequestException('guestId is required');
    }

    const guest = await this.guestsRepo.validateUserById(normalizedGuestId);
    if (!guest) {
      throw new NotFoundException(
        `Guest with ID ${normalizedGuestId} was not found`,
      );
    }

    const [bookingList, totalSpendResult, bookingRequestsResult] =
      await Promise.all([
        this.bookingsRepo.getUserBookings(normalizedGuestId, {
          filter: 'all',
          ...filters,
        }),
        this.bookingsRepo.getGuestTotalSpend(normalizedGuestId),
        this.bookingRequestsRepo.getBookingRequests({
          guestId: normalizedGuestId,
          page: 1,
          limit: 500,
          sortBy: 'createdAt',
          order: 'DESC',
        }),
      ]);

    const activeBookings = bookingList.active ?? [];
    const upcomingBookings = bookingList.upcoming ?? [];
    const pastBookings = bookingList.past ?? [];

    const bookingRequests = (bookingRequestsResult.data ?? []).map((br) => ({
      bookingRequestId: String(br.bookingRequestId),
      bookingId: String(br.bookingId),
      bookingCode: br.booking?.bookingCode ?? null,
      bookingRequestSubject: br.bookingRequestSubject,
      bookingRequestMessage: br.bookingRequestMessage ?? null,
      bookingRequestStatus: String(br.bookingRequestStatus),
      bookingRequestType: String(br.bookingRequestType),
      bookingRequestRaiseType: String(br.bookingRequestRaiseType),
      createdAt: br.createdAt
        ? new Date(br.createdAt).toISOString()
        : new Date().toISOString(),
      updatedAt: br.updatedAt
        ? new Date(br.updatedAt).toISOString()
        : new Date().toISOString(),
    }));

    const availableCredits = this.resolveGuestAvailableCredits(guest.profile);

    this.logger.log('Fetched guest bookings summary for admin', this.context, {
      guestId: normalizedGuestId,
      activeCount: activeBookings.length,
      upcomingCount: upcomingBookings.length,
      pastCount: pastBookings.length,
      bookingRequestsCount: bookingRequests.length,
      totalSpend: totalSpendResult.totalSpend,
    });

    return {
      success: true,
      message: 'Guest bookings retrieved successfully',
      guest: {
        guestId: guest.guestId,
        email: guest.email ?? null,
        mobile: guest.mobile ?? null,
        firstName: guest.profile?.firstName ?? null,
        lastName: guest.profile?.lastName ?? null,
        gender: guest.profile?.gender ?? null,
        dob: this.formatGuestDob(guest.profile?.dob),
        profilePicUrl: guest.profile?.profilePicUrl ?? null,
        status: guest.isActive ? 'Active' : 'Inactive',
        isActive: Boolean(guest.isActive),
        isRegistered: Boolean(guest.isRegistered),
        isEmailVerified: Boolean(guest.isEmailVerified),
        isMobileVerified: Boolean(guest.isMobileVerified),
        address: {
          addressLine1: guest.profile?.addressLine1 ?? null,
          addressLine2: guest.profile?.addressLine2 ?? null,
          city: guest.profile?.city ?? null,
          state: guest.profile?.state ?? null,
          country: guest.profile?.country ?? null,
          postalCode: guest.profile?.postalCode ?? null,
        },
      },
      spendAndCredits: {
        totalSpend: totalSpendResult.totalSpend,
        availableCredits,
        currency: totalSpendResult.currency,
      },
      bookingRequests,
      data: {
        activeBookings,
        upcomingBookings,
        pastBookings,
      },
      summary: {
        activeCount: activeBookings.length,
        upcomingCount: upcomingBookings.length,
        pastCount: pastBookings.length,
        totalCount:
          activeBookings.length + upcomingBookings.length + pastBookings.length,
        bookingRequestsCount: bookingRequests.length,
      },
    };
  }

  private formatGuestDob(dob?: Date | string | null): string | null {
    if (!dob) return null;
    const parsed = dob instanceof Date ? dob : new Date(dob);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 10);
  }

  private resolveGuestAvailableCredits(
    profile?: {
      preferences?: Record<string, unknown> | null;
    } | null,
  ): number {
    const prefs = profile?.preferences;
    if (!prefs || typeof prefs !== 'object') return 0;
    const raw =
      prefs.availableCredits ??
      prefs.available_credits ??
      prefs.credits ??
      prefs.creditBalance;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  /**
   * check-guest response only:
   * flatten label-value financial fields to raw values.
   */
  private sanitizeBookingSummaryForCheckGuest(
    booking: UserBookingSummaryDto,
  ): UserBookingSummaryDto {
    const extractValue = (obj: unknown): number | string | null => {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        return null;
      }
      const values = Object.values(obj as Record<string, unknown>);
      if (!values.length) return null;
      const first = values[0];
      if (typeof first === 'number' || typeof first === 'string') {
        return first;
      }
      return null;
    };

    const f = booking.financials;
    if (!f) return booking;

    const sanitizedItems = (booking.items || []).map((item) => ({
      ...item,
      quantity: Number(item.quantity) || 0,
    }));

    return {
      ...booking,
      financials: {
        subtotal: extractValue(f.subtotal) ?? 0,
        taxAmount: extractValue(f.taxAmount) ?? 0,
        serviceFee: extractValue(f.serviceFee) ?? 0,
        discountAmount: extractValue(f.discountAmount) ?? 0,
        loyaltyPoints: extractValue(f.loyaltyPoints) ?? 0,
        totalAmount: extractValue(f.totalAmount) ?? 0,
        paidAmount: extractValue(f.paidAmount) ?? 0,
        balanceDue: extractValue(f.balanceDue) ?? 0,
        currency: extractValue(f.currency) ?? 'USD',
      } as unknown as UserBookingSummaryDto['financials'],
      items: sanitizedItems,
    };
  }

  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // /**
  //  * Get admin user name from staff ID
  //  * @param staffId - Staff user ID from JWT token
  //  * @returns Admin user name (firstName + lastName) or 'system' if not found
  //  */
  // private async getAdminUserName(staffId?: string): Promise<string> {
  //   if (!staffId) {
  //     return 'system';
  //   }

  //   try {
  //     const staffUser = await this.staffRepo.findStaffById(staffId);
  //     if (staffUser) {
  //       const name = [staffUser.firstName, staffUser.lastName]
  //         .filter(Boolean)
  //         .join(' ')
  //         .trim();
  //       return name || staffUser.email || 'system';
  //     }
  //   } catch (error) {
  //     this.logger.warn(
  //       'Failed to fetch staff user for createdBy/updatedBy',
  //       this.context,
  //       { staffId, error: error.message },
  //     );
  //   }

  //   return 'system';
  // }

  /**
   * Create or update guest for admin booking flow
   * @param dto - AdminBookingGuestDto containing guest data
   * @returns AdminBookingGuestResponseDto with guest data and status
   */
  async createOrUpdateGuest(
    dto: AdminBookingGuestDto,
  ): Promise<AdminBookingGuestResponseDto> {
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // const adminUserName = await this.getAdminUserName(staffId);
    const normalizedEmail = dto.email.toLowerCase().trim();
    const normalizedMobile = dto.mobile.trim();

    this.logger.log(
      'Creating or updating guest for admin booking',
      this.context,
      {
        guestId: dto.guestId,
        email: normalizedEmail,
        mobile: normalizedMobile,
      },
    );

    let existingGuest: Guest | null = null;

    // If guestId is provided (UPDATE mode)
    if (dto.guestId) {
      existingGuest = await this.guestsRepo.validateUserById(dto.guestId);

      if (!existingGuest) {
        throw new NotFoundException(`Guest with ID ${dto.guestId} not found`);
      }

      // Validate that email doesn't belong to another guest
      if (normalizedEmail) {
        const guestWithEmail =
          await this.guestsRepo.validateUserByEmail(normalizedEmail);
        if (guestWithEmail && guestWithEmail.guestId !== dto.guestId) {
          throw new ConflictException('Email already exists');
        }
      }

      // Validate that mobile doesn't belong to another guest
      if (normalizedMobile) {
        const guestWithMobile =
          await this.guestsRepo.validateUserByMobile(normalizedMobile);
        if (guestWithMobile && guestWithMobile.guestId !== dto.guestId) {
          throw new ConflictException('Mobile already exists');
        }
      }
    } else {
      // CREATE mode - check if email or mobile already exists
      if (normalizedEmail) {
        const guestWithEmail =
          await this.guestsRepo.validateUserByEmail(normalizedEmail);
        if (guestWithEmail) {
          throw new ConflictException('Email already exists');
        }
      }

      if (normalizedMobile) {
        const guestWithMobile =
          await this.guestsRepo.validateUserByMobile(normalizedMobile);
        if (guestWithMobile) {
          throw new ConflictException('Mobile already exists');
        }
      }
    }

    let guest: Guest;
    let profile: GuestProfile | null = null;
    let isExisting = false;
    let wasUpdated = false;

    if (existingGuest) {
      // Guest exists - update if needed
      isExisting = true;
      guest = existingGuest;

      this.logger.log('Guest exists, checking for updates', this.context, {
        guestId: guest.guestId,
      });

      // Check if guest data needs updating
      const needsGuestUpdate =
        guest.email !== normalizedEmail || guest.mobile !== normalizedMobile;

      if (needsGuestUpdate) {
        guest.email = normalizedEmail;
        guest.mobile = normalizedMobile;
        await this.guestsRepo.updateGuest(guest);
        wasUpdated = true;
        this.logger.log('Updated guest basic info', this.context, {
          guestId: guest.guestId,
        });
      }

      // Get or create profile
      profile = await this.guestsRepo.findGuestProfileByGuestId(guest.guestId);

      if (profile) {
        // Update existing profile if there are changes
        const profileChanges = this.detectProfileChanges(profile, dto);
        if (profileChanges.hasChanges) {
          this.applyProfileUpdates(profile, dto);
          // TODO: Uncomment when createdBy/updatedBy tracking is needed
          // (profile as any).updatedBy = adminUserName;
          await this.guestsRepo.updateGuestProfile(profile);
          wasUpdated = true;
          this.logger.log('Updated guest profile', this.context, {
            guestId: guest.guestId,
            changes: profileChanges.changes,
          });
        } else {
          this.logger.log('No profile changes detected', this.context, {
            guestId: guest.guestId,
          });
        }
      } else {
        // Create new profile
        const profileData = this.buildProfileData(guest.guestId, dto, true);
        profile = await this.guestsRepo.saveProfile(profileData);
        wasUpdated = true;
        this.logger.log('Created new guest profile', this.context, {
          guestId: guest.guestId,
        });
      }
    } else {
      // Guest doesn't exist - create new guest
      this.logger.log('Creating new guest for admin booking', this.context, {
        email: normalizedEmail,
        mobile: normalizedMobile,
      });

      const guestData: Partial<Guest> = {
        email: normalizedEmail,
        mobile: normalizedMobile,
        isRegistered: false,
        isEmailVerified: false,
        isMobileVerified: false,
        isActive: true,
      };

      guest = await this.guestsRepo.guestSignup(guestData);

      this.logger.log('Created new guest', this.context, {
        guestId: guest.guestId,
      });

      // Create profile
      const profileData = this.buildProfileData(guest.guestId, dto, true);
      profile = await this.guestsRepo.saveProfile(profileData);

      this.logger.log('Created guest profile', this.context, {
        guestId: guest.guestId,
      });
    }

    // Build response
    const response = this.buildResponse(guest, profile, isExisting, wasUpdated);

    this.logger.log('Admin booking guest operation completed', this.context, {
      guestId: guest.guestId,
      isExisting,
      wasUpdated,
    });

    // Send email notifications to guest and admin only when contact is used for reference (contactUseReference !== false)
    const shouldSendMail = dto.contactUseReference !== false;
    if (shouldSendMail) {
      this.sendGuestNotifications(guest, profile, isExisting, wasUpdated).catch(
        (error) => {
          // Log error but don't fail the request
          this.logger.error(
            'Failed to send guest notifications',
            error instanceof Error ? error.stack : String(error),
            this.context,
            { guestId: guest.guestId },
          );
        },
      );
    } else {
      this.logger.log(
        'Skipping guest notifications (contactUseReference is false)',
        this.context,
        { guestId: guest.guestId },
      );
    }

    return response;
  }

  /**
   * Send email notifications to guest and admin when guest is created or updated
   */
  private async sendGuestNotifications(
    guest: Guest,
    profile: GuestProfile | null,
    isExisting: boolean,
    wasUpdated: boolean,
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || 'sudhir@odyssey-resorts.com';
    const notificationBcc =
      this.config.get<string>('NOTIFICATION_BCC') ||
      'suhail@odyssey-resorts.com';

    const guestEmail = guest.email || '';
    const guestName =
      profile?.firstName && profile?.lastName
        ? `${profile.firstName} ${profile.lastName}`
        : profile?.firstName || guest.email?.split('@')[0] || 'Guest';

    if (!guestEmail) {
      this.logger.warn(
        'Cannot send guest notification - guest email not found',
        this.context,
        { guestId: guest.guestId },
      );
      return;
    }

    const action = isExisting
      ? wasUpdated
        ? 'updated'
        : 'accessed'
      : 'created';
    const actionTitle = isExisting
      ? wasUpdated
        ? 'Guest Profile Updated'
        : 'Guest Profile Accessed'
      : 'New Guest Added';

    // Guest notification payload
    const guestNotificationPayload = {
      to: [guestEmail],
      type: 'EMAIL',
      subject: isExisting
        ? wasUpdated
          ? 'Your Profile Has Been Updated'
          : 'Profile Access Notification'
        : 'Welcome! Your Account Has Been Created',
      content: this.buildGuestEmailContent(
        guest,
        profile,
        isExisting,
        wasUpdated,
      ),
      keywords: {
        ...getEmailTemplateKeywordDefaults(this.config),
        guestName,
        guestId: String(guest.guestId || ''),
        email: guestEmail,
        mobile: guest.mobile || 'N/A',
        firstName: profile?.firstName || 'N/A',
        lastName: profile?.lastName || 'N/A',
        supportPhone:
          this.config.get<string>('SUPPORT_PHONE') ||
          this.config.get<string>('SUPPORT_PHONE_NO') ||
          '+1 (888) 660-4620',
      },
      withGeneralTemplate: true,
      sendNotificationTo: NotificationSendTypeEnum.CLIENT,
    };

    // Admin notification payload
    const adminNotificationPayload = {
      to: [adminEmail],
      bcc: [
        this.config.get<string>('NOTIFICATION_BCC') ||
          'it-admin@odyssey-resorts.com',
      ],
      type: 'EMAIL',
      subject: `${actionTitle} - ${guestName}`,
      content: this.buildAdminGuestEmailContent(
        guest,
        profile,
        isExisting,
        wasUpdated,
      ),
      keywords: {
        guestName: guestName,
        guestId: guest.guestId,
        email: guestEmail,
        mobile: guest.mobile || 'N/A',
        action: action,
      },
      withGeneralTemplate: true,
      sendNotificationTo: NotificationSendTypeEnum.ADMIN,
    };

    // Send guest notification
    this.logger.log(`Sending ${action} notification to guest`, this.context, {
      email: guestEmail,
      guestId: guest.guestId,
      action: action,
    });

    try {
      await axios.post(
        `${notificationServiceUrl}/api/notification/send`,
        guestNotificationPayload,
        {
          timeout: 10000,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      this.logger.log(
        `Guest ${action} notification sent successfully`,
        this.context,
        {
          email: guestEmail,
          guestId: guest.guestId,
        },
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to send guest ${action} notification`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          email: guestEmail,
          guestId: guest.guestId,
          error: error.message,
        },
      );
    }

    // Send admin notification
    this.logger.log(
      `Sending ${actionTitle} notification to admin`,
      this.context,
      {
        adminEmail: adminEmail,
        guestId: guest.guestId,
        action: action,
      },
    );

    try {
      await axios.post(
        `${notificationServiceUrl}/api/notification/send`,
        adminNotificationPayload,
        {
          timeout: 10000,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      this.logger.log(
        `Admin ${actionTitle} notification sent successfully`,
        this.context,
        {
          adminEmail: adminEmail,
          guestId: guest.guestId,
        },
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to send admin ${actionTitle} notification`,
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          adminEmail: adminEmail,
          guestId: guest.guestId,
          error: error.message,
        },
      );
    }
  }

  /**
   * Build HTML email content for guest notification
   */
  private buildGuestEmailContent(
    guest: Guest,
    profile: GuestProfile | null,
    isExisting: boolean,
    wasUpdated: boolean,
  ): string {
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const guestName =
      profile?.firstName && profile?.lastName
        ? `${profile.firstName} ${profile.lastName}`
        : profile?.firstName || guest.email?.split('@')[0] || 'Guest';

    const supportPhone =
      this.config.get<string>('SUPPORT_PHONE') ||
      this.config.get<string>('SUPPORT_PHONE_NO') ||
      '+1 (888) 660-4620';

    const mailOrange = '#F59E0B';
    const labelCell =
      'padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;';
    const valueCell =
      'padding:15px; border:1px solid #dee2e6; vertical-align:top; background-color:#ffffff; color:#212529;';

    const headerTitle = isExisting
      ? wasUpdated
        ? 'Profile Updated'
        : 'Profile Access Notification'
      : 'Welcome to AOAP';

    const headerSubtitle = isExisting
      ? wasUpdated
        ? 'Your guest profile was updated'
        : 'Your guest profile was accessed'
      : 'Your guest account is ready';

    let bodyHtml = '';
    if (!isExisting) {
      bodyHtml = `
    <p style="margin:0 0 10px 0;">Your account has been successfully created.</p>
    <p style="margin:0 0 20px 0;">Welcome! Your guest account is now active. You can sign in and manage your bookings with America's Outdoor Adventure Park.</p>`;
    } else if (wasUpdated) {
      bodyHtml = `
    <p style="margin:0 0 10px 0;">Your profile has been successfully updated.</p>
    <p style="margin:0 0 20px 0;">If you did not make these changes, please contact our support team immediately at <strong style="color:${mailOrange};">${esc(supportPhone)}</strong>.</p>`;
    } else {
      bodyHtml = `
    <p style="margin:0 0 10px 0;">This is to inform you that your guest profile was accessed by an administrator.</p>
    <p style="margin:0 0 20px 0;">If you did not expect this activity or believe it was unauthorized, please contact support immediately at <strong style="color:${mailOrange};">${esc(supportPhone)}</strong>.</p>`;
    }

    const footerNote = isExisting
      ? wasUpdated
        ? 'This is an automated notification regarding a change to your guest profile.'
        : 'This is an automated security notification regarding access to your guest profile.'
      : "This is an automated welcome message from America's Outdoor Adventure Park.";

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif; line-height:1.6; color:#333;">

  <div style="background-color:${mailOrange}; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">${esc(headerTitle)}</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.95;">${esc(headerSubtitle)}</p>
  </div>

  <div style="padding:30px; font-size:15px;">
    <p style="margin:0 0 15px 0;">Hello <strong>${esc(guestName)}</strong>,</p>
    ${bodyHtml}

    <table style="width:100%; border-collapse:collapse; margin:0 0 20px 0;">
      <tr>
        <td style="${labelCell}">Guest ID</td>
        <td style="${valueCell}"><strong>${esc(guest.guestId)}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Email</td>
        <td style="${valueCell}">${esc(guest.email || '—')}</td>
      </tr>
    </table>

    <p style="margin:0 0 8px 0;">
      Warm regards,<br />
      <strong>The AOAP Team</strong>
    </p>

    <div style="margin-top:20px; padding-top:15px; border-top:1px solid #dee2e6; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin:0; font-style:italic;">
        <strong>Note:</strong> ${esc(footerNote)}
      </p>
    </div>
  </div>

</div>`;
  }

  /**
   * Build HTML email content for admin notification
   */
  private buildAdminGuestEmailContent(
    guest: Guest,
    profile: GuestProfile | null,
    isExisting: boolean,
    wasUpdated: boolean,
  ): string {
    const guestName =
      profile?.firstName && profile?.lastName
        ? `${profile.firstName} ${profile.lastName}`
        : profile?.firstName || guest.email?.split('@')[0] || 'Guest';

    const actionText = isExisting
      ? wasUpdated
        ? 'A guest profile has been updated.'
        : 'A guest profile has been accessed.'
      : 'A new guest has been added to the system.';

    const timestamp = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              margin: 0;
              padding: 0;
              background-color: #f4f4f4;
            }
            .container {
              max-width: 700px;
              margin: 20px auto;
              background-color: #ffffff;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header {
              background-color: ${isExisting ? '#F59E0B' : '#28a745'};
              color: #ffffff;
              padding: 30px 20px;
              text-align: center;
            }
            .header h2 {
              margin: 0;
              font-size: 24px;
              font-weight: 600;
            }
            .content {
              padding: 30px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0;
            }
            table td {
              padding: 15px;
              border: 1px solid #dee2e6;
              vertical-align: top;
            }
            .label-cell {
              background-color: #f8f9fa;
              font-weight: bold;
              color: #495057;
              width: 250px;
            }
            .value-cell {
              background-color: #ffffff;
              color: #212529;
            }
            .value-cell a {
              color: #F59E0B;
              text-decoration: none;
            }
            .footer {
              margin-top: 20px;
              padding-top: 15px;
              border-top: 1px solid #dee2e6;
              color: #6c757d;
              font-size: 12px;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>${isExisting ? (wasUpdated ? 'Guest Profile Updated' : 'Guest Profile Accessed') : 'New Guest Added'}</h2>
            </div>
            <div class="content">
              <p style="font-size: 16px; margin-bottom: 20px;">${actionText}</p>
              
              <table>
                <tr>
                  <td class="label-cell">Guest ID:</td>
                  <td class="value-cell"><strong>${guest.guestId}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Name:</td>
                  <td class="value-cell"><strong>${guestName}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${guest.email}">${guest.email}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Mobile:</td>
                  <td class="value-cell"><a href="tel:${guest.mobile || ''}">${guest.mobile || 'N/A'}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Status:</td>
                  <td class="value-cell">${isExisting ? (wasUpdated ? 'Updated' : 'Accessed') : 'New Guest'}</td>
                </tr>
              </table>
              
              <div class="footer">
                <p>Timestamp: ${timestamp}</p>
                <p>This is an automated notification from the admin booking system.</p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  /**
   * Detect if profile has changes compared to DTO
   */
  private detectProfileChanges(
    profile: GuestProfile,
    dto: AdminBookingGuestDto,
  ): { hasChanges: boolean; changes: string[] } {
    const changes: string[] = [];

    if (profile.firstName !== dto.firstName) changes.push('firstName');
    if (profile.lastName !== dto.lastName) changes.push('lastName');

    return {
      hasChanges: changes.length > 0,
      changes,
    };
  }

  /**
   * Apply updates to profile from DTO
   */
  private applyProfileUpdates(
    profile: GuestProfile,
    dto: AdminBookingGuestDto,
  ): void {
    profile.firstName = dto.firstName.trim();
    profile.lastName = dto.lastName.trim();
  }

  /**
   * Build profile data from DTO
   * @param guestId - Guest ID
   * @param dto - AdminBookingGuestDto
   * @param isNew - Whether this is a new profile (true) or update (false)
   */
  private buildProfileData(
    guestId: string,
    dto: AdminBookingGuestDto,
    isNew: boolean = false,
  ): DeepPartial<GuestProfile> {
    const profileData: any = {
      guest: { guestId },
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
    };

    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // // Set createdBy for new profiles, updatedBy for updates
    // if (isNew) {
    //   profileData.createdBy = adminUserName;
    //   profileData.updatedBy = adminUserName; // Also set updatedBy on creation
    // } else {
    //   profileData.updatedBy = adminUserName;
    // }

    return profileData;
  }

  /**
   * Build response DTO from guest and profile
   */
  private buildResponse(
    guest: Guest,
    profile: GuestProfile | null,
    isExisting: boolean,
    wasUpdated: boolean,
  ): AdminBookingGuestResponseDto {
    return {
      guestId: guest.guestId,
      email: guest.email,
      mobile: guest.mobile || '',
      firstName: profile?.firstName,
      lastName: profile?.lastName,
      gender: profile?.gender,
      dob: profile?.dob
        ? profile.dob instanceof Date
          ? profile.dob.toISOString().split('T')[0]
          : String(profile.dob).split('T')[0]
        : undefined,
      profilePicUrl: profile?.profilePicUrl,
      addressLine1: profile?.addressLine1,
      addressLine2: profile?.addressLine2,
      city: profile?.city,
      state: profile?.state,
      country: profile?.country,
      postalCode: profile?.postalCode,
      preferences: profile?.preferences || undefined,
      isExisting,
      wasUpdated,
    };
  }

  /**
   * Create booking directly by admin (without cart)
   * @param dto - AdminCreateBookingDto containing booking data
   * @param staffId - Optional staff ID who created the booking
   * @returns Created Booking
   */
  async createBooking(
    dto: AdminCreateBookingDto,
    staffId?: string,
  ): Promise<Booking> {
    this.logger.log('Creating booking via admin', this.context, {
      guestId: dto.guestId,
      unitsCount: dto.units.length,
      totalAmount: dto.totalAmount,
      staffId,
    });

    // Validate guest exists by getting profile (which includes guest relation)
    const guestProfile = await this.guestsRepo.findGuestProfileByGuestId(
      dto.guestId,
    );

    let guest: Guest | null = null;

    if (guestProfile && guestProfile.guest) {
      guest = guestProfile.guest;
    } else {
      // If no profile, try to find guest directly
      // Since GuestsRepo doesn't expose findOne, we'll need to check differently
      // For now, we'll let the booking creation proceed and validate at the repo level
      // Actually, let's throw an error if guest doesn't exist
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} not found. Please ensure the guest exists before creating a booking.`,
      );
    }

    if (!guest) {
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} not found. Please ensure the guest exists before creating a booking.`,
      );
    }

    if (!guest.isActive) {
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} is not active and cannot have bookings created.`,
      );
    }

    this.logger.log('Guest validation passed', this.context, {
      guestId: guest.guestId,
      email: guest.email,
    });

    // Convert AdminCreateBookingDto to CreateBookingDto format (without cartId)
    // We'll need to call the bookingsRepo.createBooking but with cartId as null
    // Since the existing createBooking requires cartId, we'll create a modified version
    // that allows null cartId for admin bookings

    // Validate each booking unit
    for (let index = 0; index < dto.units.length; index++) {
      const unit = dto.units[index];
      const unitIndex = index;

      // Validate and convert productId
      const productIdNum = parseInt(unit.productId, 10);
      if (isNaN(productIdNum)) {
        throw new BadRequestException(
          `Unit ${unitIndex + 1}: Invalid product ID "${unit.productId}". Product ID must be a valid number.`,
        );
      }

      assertValidStayDateRange(unit.startDate, unit.endDate, {
        unitLabel: `Unit ${unitIndex + 1}`,
        rejectPastCheckIn: true,
      });

      const maxEndDateFromStart = new Date(unit.startDate);
      maxEndDateFromStart.setFullYear(maxEndDateFromStart.getFullYear() + 2);
      const endDate = new Date(unit.endDate);

      if (endDate > maxEndDateFromStart) {
        throw new BadRequestException(
          `Unit ${unitIndex + 1}: End date cannot be more than 2 years from start date.`,
        );
      }
    }

    // Calculate total guests
    const totalGuests = dto.units.reduce(
      (sum, unit) => sum + unit.guestsCount * (unit.quantity || 1),
      0,
    );

    // Convert AdminCreateBookingDto to CreateBookingDto format
    const createBookingDto = {
      guestId: dto.guestId,
      cartId: '', // Will be ignored in createAdminBooking
      units: dto.units,
      subtotal: dto.subtotal,
      taxAmount: dto.taxAmount,
      serviceFee: dto.serviceFee,
      petFee: dto.petFee,
      discountAmount: dto.discountAmount,
      totalAmount: dto.totalAmount,
      currency: dto.currency,
      pricingBreakdown: dto.pricingBreakdown,
      status: dto.status,
    };

    // Use the createAdminBooking method which doesn't require cart validation
    const savedBooking = await this.bookingsRepo.createAdminBooking(
      createBookingDto,
      staffId,
    );

    this.logger.log('Admin booking created successfully', this.context, {
      bookingId: savedBooking.bookingId,
      bookingCode: savedBooking.bookingCode,
      guestId: savedBooking.guestId,
    });

    // Get full booking details for notifications
    const bookingDetail = await this.bookingsRepo.getBookingDetail(
      savedBooking.bookingId,
    );

    // Resolve payment URL once — invoice PDF and confirmation email must not each
    // call create-booking-checkout (second call expires the first Stripe session).
    const paymentUrl = await this.resolveInvoicePaymentUrl(bookingDetail);

    const { invoiceFilename, invoiceAttachmentUrl } =
      await this.createAndStoreBookingInvoice(bookingDetail, guest, paymentUrl);

    // Get guest with profile for notifications
    const guestWithProfile = await this.guestsRepo.findGuestProfileByGuestId(
      dto.guestId,
    );
    const guestForNotification = guestWithProfile?.guest || guest;

    // Send email notifications to guest and admin
    await this.sendBookingNotifications(
      bookingDetail,
      guestForNotification,
      invoiceAttachmentUrl,
      invoiceFilename,
      paymentUrl,
    );

    // Send add-booking guest profile details notification (with booking code)
    await this.sendGuestProfileAccessNotification(
      guestForNotification,
      guestWithProfile,
      savedBooking.bookingCode,
    );

    return { ...savedBooking } as Booking;
  }

  /**
   * Create or update booking directly by admin
   * If bookingId is provided, updates existing booking; otherwise creates new booking
   * @param dto - AdminUpdateBookingDto containing booking data (with optional bookingId)
   * @param staffId - Optional staff ID who created/updated the booking
   * @returns Created or Updated Booking
   */
  async createOrUpdateBooking(
    dto: AdminUpdateBookingDto,
    staffId?: string,
  ): Promise<Booking> {
    // If bookingId is provided, update existing booking
    if (dto.bookingId) {
      return await this.updateBooking(dto, staffId);
    } else {
      // Otherwise, create new booking
      return await this.createBooking(dto, staffId);
    }
  }

  /**
   * Update booking directly by admin (without cart)
   * @param dto - AdminUpdateBookingDto containing booking data with bookingId
   * @param staffId - Optional staff ID who updated the booking
   * @returns Updated Booking
   */
  async updateBooking(
    dto: AdminUpdateBookingDto,
    staffId?: string,
  ): Promise<Booking> {
    if (!dto.bookingId) {
      throw new BadRequestException(
        'Booking ID is required for updating a booking.',
      );
    }

    this.logger.log(
      'Updating booking via admin - will hard delete all existing units and guests, then insert new data',
      this.context,
      {
        bookingId: dto.bookingId,
        guestId: dto.guestId,
        unitsCount: dto.units.length,
        totalAmount: dto.totalAmount,
        staffId,
      },
    );

    // Validate guest exists
    const guestProfile = await this.guestsRepo.findGuestProfileByGuestId(
      dto.guestId,
    );

    let guest: Guest | null = null;

    if (guestProfile && guestProfile.guest) {
      guest = guestProfile.guest;
    } else {
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} not found. Please ensure the guest exists before updating a booking.`,
      );
    }

    if (!guest) {
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} not found. Please ensure the guest exists before updating a booking.`,
      );
    }

    if (!guest.isActive) {
      throw new BadRequestException(
        `Guest with ID ${dto.guestId} is not active and cannot have bookings updated.`,
      );
    }

    this.logger.log('Guest validation passed', this.context, {
      guestId: guest.guestId,
      email: guest.email,
    });

    // Validate each booking unit
    for (let index = 0; index < dto.units.length; index++) {
      const unit = dto.units[index];
      const unitIndex = index;

      // Validate and convert productId
      const productIdNum = parseInt(unit.productId, 10);
      if (isNaN(productIdNum)) {
        throw new BadRequestException(
          `Unit ${unitIndex + 1}: Invalid product ID "${unit.productId}". Product ID must be a valid number.`,
        );
      }

      assertValidStayDateRange(unit.startDate, unit.endDate, {
        unitLabel: `Unit ${unitIndex + 1}`,
        rejectPastCheckIn: true,
      });

      const maxEndDateFromStart = new Date(unit.startDate);
      maxEndDateFromStart.setFullYear(maxEndDateFromStart.getFullYear() + 2);
      const endDate = new Date(unit.endDate);

      if (endDate > maxEndDateFromStart) {
        throw new BadRequestException(
          `Unit ${unitIndex + 1}: End date cannot be more than 2 years from start date.`,
        );
      }
    }

    // Convert AdminUpdateBookingDto to CreateBookingDto format
    const createBookingDto = {
      guestId: dto.guestId,
      cartId: '', // Will be ignored in updateAdminBooking
      units: dto.units,
      subtotal: dto.subtotal,
      taxAmount: dto.taxAmount,
      petFee: dto.petFee,
      serviceFee: dto.serviceFee,
      discountAmount: dto.discountAmount,
      totalAmount: dto.totalAmount,
      currency: dto.currency,
      pricingBreakdown: dto.pricingBreakdown,
      status: dto.status,
    };

    // Use the updateAdminBooking method
    const updatedBooking = await this.bookingsRepo.updateAdminBooking(
      dto.bookingId,
      createBookingDto,
      staffId,
    );

    this.logger.log('Admin booking updated successfully', this.context, {
      bookingId: updatedBooking.bookingId,
      bookingCode: updatedBooking.bookingCode,
      guestId: updatedBooking.guestId,
    });

    return updatedBooking;
  }

  /**
   * Writes invoice PDF to private S3 (invoices/&lt;env&gt;/INV-{bookingCode}.pdf).
   * Overwrites the canonical object when payment status or totals change.
   */
  private async putBookingInvoicePdfOnS3(
    bookingDetail: any,
    pdfBuffer: Buffer,
  ): Promise<{ invoiceFilename: string; key: string }> {
    const safeCode = String(
      bookingDetail.bookingCode || bookingDetail.bookingId || 'UNKNOWN',
    ).replace(/[^A-Za-z0-9_-]/g, '');
    const envFolder = this.getInvoiceS3EnvFolder();
    const key =
      buildBookingInvoiceS3Key(envFolder, safeCode) ||
      `invoices/${envFolder}/INV-${safeCode}.pdf`;
    const invoiceFilename =
      buildBookingInvoiceFilename(safeCode) || `INV-${safeCode}.pdf`;
    await this.s3.putObject(key, pdfBuffer);
    return { invoiceFilename, key };
  }

  private async createAndStoreBookingInvoice(
    bookingDetail: any,
    guest: Guest,
    paymentUrl?: string | null,
  ): Promise<{
    invoiceFilename: string;
    invoiceAttachmentUrl: string;
  }> {
    const pdfBuffer = await this.generateBookingInvoicePdf(
      bookingDetail,
      guest,
      paymentUrl,
    );

    const { invoiceFilename, key } = await this.putBookingInvoicePdfOnS3(
      bookingDetail,
      pdfBuffer,
    );

    // S3 invoice objects are not public. The notification service downloads
    // attachments by HTTP, so we pass a short-lived signed URL.
    const invoiceAttachmentUrl = await this.s3.getSignedUrlForGet(key, 900);

    return { invoiceFilename, invoiceAttachmentUrl };
  }

  /**
   * Generate invoice for booking code, upload to private S3, return the same PDF.
   * Use after successful payment so a canonical copy exists in S3 (same path as admin-created bookings).
   */
  async generateStoreAndReturnBookingInvoiceByCode(
    bookingCode: string,
  ): Promise<{
    buffer: Buffer;
    filename: string;
    contentType: string;
  }> {
    const safeCode = String(bookingCode || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!safeCode) {
      throw new BadRequestException('Invalid booking code');
    }

    const bookingDetail =
      await this.bookingsRepo.getBookingDetailByCode(safeCode);
    if (!bookingDetail) {
      throw new NotFoundException(
        `Booking not found for booking code ${bookingCode}`,
      );
    }

    if (!bookingDetail.guestId) {
      throw new NotFoundException(
        `Guest not linked for booking code ${bookingCode}`,
      );
    }

    const guest = await this.guestsRepo.validateUserById(bookingDetail.guestId);
    if (!guest) {
      throw new NotFoundException(
        `Guest not found for booking code ${bookingCode}`,
      );
    }

    const pdfBuffer = await this.generateBookingInvoicePdf(
      bookingDetail,
      guest,
    );
    const { invoiceFilename } = await this.putBookingInvoicePdfOnS3(
      bookingDetail,
      pdfBuffer,
    );

    return {
      buffer: pdfBuffer,
      filename: invoiceFilename,
      contentType: 'application/pdf',
    };
  }

  private getInvoiceS3EnvFolder(): string {
    // Invoice S3 folder is controlled only by APP_ENV.
    // If APP_ENV is not provided, always default to "dev".
    const envRaw = (this.config.get<string>('APP_ENV') || 'dev')?.toLowerCase();

    if (envRaw === 'production' || envRaw === 'prod') return 'prod';
    if (envRaw === 'staging' || envRaw === 'stage') return 'stage';
    return 'dev';
  }

  /**
   * Downloads booking invoice PDF from S3 (works even when S3 objects are not public).
   */
  async downloadBookingInvoice(bookingId: string): Promise<{
    buffer: Buffer;
    filename: string;
    contentType: string;
  }> {
    const bookingDetail = await this.bookingsRepo.getBookingDetail(bookingId);
    const bookingCode = bookingDetail?.bookingCode || bookingId;

    return this.downloadBookingInvoiceByCode(String(bookingCode));
  }

  /**
   * Downloads booking invoice PDF from S3 by `bookingCode` (alphanumeric).
   * Useful when calling the invoice endpoint with bookingCode instead of bigint bookingId.
   */
  async downloadBookingInvoiceByCode(bookingCode: string): Promise<{
    buffer: Buffer;
    filename: string;
    contentType: string;
  }> {
    const safeCode = String(bookingCode || '').replace(/[^A-Za-z0-9_-]/g, '');

    if (!safeCode) {
      throw new BadRequestException('Invalid booking code');
    }

    const envFolder = this.getInvoiceS3EnvFolder();
    const canonicalKey =
      buildBookingInvoiceS3Key(envFolder, safeCode) ||
      `invoices/${envFolder}/INV-${safeCode}.pdf`;
    const canonicalFilename =
      buildBookingInvoiceFilename(safeCode) || `INV-${safeCode}.pdf`;

    let key = canonicalKey;
    let filename = canonicalFilename;

    try {
      const s3Obj = await this.s3.getObject(canonicalKey);
      return this.bufferFromS3InvoiceObject(
        s3Obj,
        canonicalFilename,
        canonicalKey,
      );
    } catch {
      // Fall through to legacy dated keys (INV-YYYYMMDD-CODE.pdf)
    }

    const prefix = `invoices/${envFolder}/INV-`;
    const objects = await this.s3.listObjectsWithPrefix(prefix);
    const legacyCandidates = objects
      .filter((o) => o.key.endsWith(`-${safeCode}.pdf`))
      .filter((o) => o.key.includes('/INV-') && o.key !== canonicalKey);

    if (!legacyCandidates.length) {
      throw new NotFoundException(
        `Invoice not found in S3 for booking code ${bookingCode}`,
      );
    }

    legacyCandidates.sort((a, b) => {
      const at = a.lastModified ? +a.lastModified : 0;
      const bt = b.lastModified ? +b.lastModified : 0;
      return bt - at;
    });

    key = legacyCandidates[0].key;
    filename = key.split('/').pop() || canonicalFilename;

    const s3Obj = await this.s3.getObject(key);
    return this.bufferFromS3InvoiceObject(s3Obj, filename, key);
  }

  private async bufferFromS3InvoiceObject(
    s3Obj: unknown,
    filename: string,
    _key: string,
  ): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
    const body = (s3Obj as any)?.Body;
    const contentType = (s3Obj as any)?.ContentType || 'application/pdf';

    if (!body) {
      throw new BadRequestException('S3 invoice object body empty');
    }

    if (typeof body === 'string') {
      return { buffer: Buffer.from(body), filename, contentType };
    }

    if (body instanceof Uint8Array) {
      return { buffer: Buffer.from(body), filename, contentType };
    }

    if (typeof (body as any)?.transformToByteArray === 'function') {
      const bytes = await (body as any).transformToByteArray();
      return { buffer: Buffer.from(bytes), filename, contentType };
    }

    const chunks: Buffer[] = [];
    const stream = body as any;
    if (typeof stream[Symbol.asyncIterator] === 'function') {
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return { buffer: Buffer.concat(chunks), filename, contentType };
    }

    const buf = await new Promise<Buffer>((resolve, reject) => {
      const writable: Buffer[] = [];
      stream.on('data', (chunk: any) => writable.push(Buffer.from(chunk)));
      stream.on('end', () => resolve(Buffer.concat(writable)));
      stream.on('error', reject);
    });

    return { buffer: buf, filename, contentType };
  }

  /** Admin-panel bookings have no cart; web/guest bookings always have a cartId. */
  private isAdminPanelBooking(bookingDetail: any): boolean {
    const cartId = bookingDetail?.cartId;
    return cartId == null || String(cartId).trim() === '';
  }

  private getExistingInvoicePaymentUrl(bookingDetail: any): string | null {
    // Remaining balance requires a new Stripe session; deposit links are often expired.
    if (this.bookingInvoiceNeedsPaymentLink(bookingDetail)) {
      return null;
    }
    const candidates = [
      bookingDetail?.stripeCheckoutUrl,
      bookingDetail?.paymentUrl,
      bookingDetail?.checkoutUrl,
      bookingDetail?.paymentLink,
      bookingDetail?.payments?.[0]?.checkoutUrl,
      bookingDetail?.payments?.[0]?.paymentUrl,
      bookingDetail?.payments?.[0]?.paymentLink,
    ];
    for (const c of candidates) {
      const raw = String(c || '').trim();
      if (/^https?:\/\//i.test(raw)) return raw;
    }
    return null;
  }

  private bookingInvoiceNeedsPaymentLink(bookingDetail: any): boolean {
    const totalAmount = Number(
      bookingDetail?.pricing?.totalAmount || bookingDetail?.totalAmount || 0,
    );
    const payments = Array.isArray(bookingDetail?.payments)
      ? bookingDetail.payments
      : [];
    const paidStatuses = ['COMPLETED', 'SUCCESS', 'PAID', 'FULLY_PAID'];
    let totalPaid = 0;
    for (const p of payments) {
      if (!p || p.isActive === false) continue;
      const ps = String(p?.status || p?.paymentStatus || '').toUpperCase();
      if (paidStatuses.includes(ps)) {
        totalPaid += Number(p?.amount || 0);
      }
    }
    const balance =
      bookingDetail?.remainingBalance != null
        ? Math.max(0, Number(bookingDetail.remainingBalance))
        : Math.max(0, totalAmount - totalPaid);
    return balance > 0.5;
  }

  private enrichBookingDetailWithPaymentUrl(
    bookingDetail: any,
    paymentUrl: string | null | undefined,
  ): any {
    const url = String(paymentUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) return bookingDetail;
    return {
      ...bookingDetail,
      paymentUrl: url,
      stripeCheckoutUrl: bookingDetail?.stripeCheckoutUrl || url,
    };
  }

  private async generateBookingInvoicePdf(
    bookingDetail: any,
    guest: Guest,
    paymentUrl?: string | null,
  ): Promise<Buffer> {
    const logoBuffer = await this.loadInvoiceLogoBuffer();
    const hidePaymentButton = this.isAdminPanelBooking(bookingDetail);

    let detailForPdf = bookingDetail;
    if (!hidePaymentButton) {
      let resolvedUrl =
        paymentUrl && /^https?:\/\//i.test(String(paymentUrl))
          ? String(paymentUrl).trim()
          : this.getExistingInvoicePaymentUrl(bookingDetail);
      if (!resolvedUrl && this.bookingInvoiceNeedsPaymentLink(bookingDetail)) {
        resolvedUrl = await this.resolveInvoicePaymentUrl(bookingDetail);
      }
      detailForPdf = this.enrichBookingDetailWithPaymentUrl(
        bookingDetail,
        resolvedUrl,
      );
    }

    const invoiceNumber = buildBookingInvoiceNumber(
      bookingDetail?.bookingCode || bookingDetail?.bookingId,
    );

    return InvoicePdfHelper.createBookingInvoicePdf({
      bookingDetail: {
        ...detailForPdf,
        ...(invoiceNumber ? { invoiceNumber } : {}),
      },
      guest,
      logoBuffer,
      hidePaymentButton,
    });
  }

  private getDefaultInvoiceLogoUrl(): string {
    const envFolder = this.getInvoiceS3EnvFolder();
    // Stage can share dev logo bucket/object unless explicitly configured.
    const bucket = envFolder === 'prod' ? 'aoap-prod' : 'aoap-dev';
    return `https://${bucket}.s3.amazonaws.com/aoap-logo.png`;
  }

  private async loadInvoiceLogoBuffer(): Promise<Buffer | null> {
    const configuredSource = (
      this.config.get<string>('AOAP_LOGO_PATH') ||
      this.config.get<string>('AOAP_INVOICE_LOGO_PATH') ||
      ''
    ).trim();
    const source = configuredSource || this.getDefaultInvoiceLogoUrl();
    if (!source) return null;

    try {
      if (/^https?:\/\//i.test(source)) {
        const response = await axios.get<ArrayBuffer>(source, {
          responseType: 'arraybuffer',
          timeout: 15000,
          validateStatus: (status) => status >= 200 && status < 300,
        });
        return Buffer.from(response.data);
      }

      return await fs.promises.readFile(source);
    } catch (error: any) {
      this.logger.warn(
        `Invoice logo could not be loaded from ${source}: ${error?.message || error}`,
        this.context,
      );
      return null;
    }
  }

  private async resolveInvoicePaymentUrl(
    bookingDetail: any,
  ): Promise<string | null> {
    const paymentServiceUrl =
      this.config.get<string>('PAYMENT_URL') || 'http://localhost:9393';
    const bookingId = bookingDetail?.bookingId
      ? String(bookingDetail.bookingId)
      : '';
    const cartId = bookingDetail?.cartId ? String(bookingDetail.cartId) : '';
    const webBaseUrl = this.config.get<string>('WEB_BASE_URL') || '';
    const locale = String(this.config.get<string>('DEFAULT_LOCALE') || 'en')
      .trim()
      .replace(/^\/+|\/+$/g, '');
    const base = webBaseUrl ? webBaseUrl.replace(/\/$/, '') : '';
    const hasLocalePath = base
      ? new RegExp(`/${locale}(/|$)`).test(base)
      : false;
    const prefix = hasLocalePath ? '' : `/${locale}`;
    const encodedId = encodeURIComponent(bookingId);
    const successUrl = base
      ? `${base}${prefix}/booking-confirmation?session_id={CHECKOUT_SESSION_ID}&booking_id=${encodedId}&bookingId=${encodedId}`
      : undefined;
    const cancelUrl = webBaseUrl
      ? `${webBaseUrl.replace(
          /\/$/,
          '',
        )}/checkout-page?payment=failed&cart_id=${encodeURIComponent(
          cartId,
        )}&booking_id=${encodeURIComponent(bookingId)}`
      : undefined;
    const webCheckoutFallback = webBaseUrl
      ? `${webBaseUrl.replace(/\/$/, '')}/checkout-page?cart_id=${encodeURIComponent(
          cartId,
        )}`
      : null;

    if (bookingId) {
      const bookingPayload = {
        bookingId,
        ...(successUrl ? { successUrl } : {}),
        ...(cancelUrl ? { cancelUrl } : {}),
      };
      const bookingEndpoints = [
        `${paymentServiceUrl.replace(/\/$/, '')}/api/payment/create-booking-checkout`,
        `${paymentServiceUrl.replace(/\/$/, '')}/create-booking-checkout`,
      ];

      for (const endpoint of bookingEndpoints) {
        try {
          const response = await axios.post(endpoint, bookingPayload, {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          });
          const checkoutUrl = String(response?.data?.checkoutUrl || '').trim();
          if (/^https?:\/\//i.test(checkoutUrl)) return checkoutUrl;
        } catch {
          // Try next endpoint
        }
      }
    }

    // Fallback to any pre-existing URL only if fresh generation failed.
    const existing = this.getExistingInvoicePaymentUrl(bookingDetail);
    if (existing) return existing;

    if (!cartId) return webCheckoutFallback;

    try {
      const cart = await this.cartRepo.getCartById(cartId);
      const sessionToken = String(cart?.sessionToken || '').trim();
      if (!sessionToken) return webCheckoutFallback;

      const payload = { cartId, sessionToken };
      const endpoints = [
        `${paymentServiceUrl.replace(/\/$/, '')}/api/payment/create-checkout-session`,
        `${paymentServiceUrl.replace(/\/$/, '')}/create-checkout-session`,
      ];

      for (const endpoint of endpoints) {
        try {
          const response = await axios.post(endpoint, payload, {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' },
          });
          const checkoutUrl = String(response?.data?.checkoutUrl || '').trim();
          if (/^https?:\/\//i.test(checkoutUrl)) return checkoutUrl;
        } catch {
          // Try next endpoint
        }
      }
    } catch {
      return webCheckoutFallback;
    }

    return webCheckoutFallback;
  }

  /**
   * Send email notifications to guest and admin when booking is created
   */
  private async sendBookingNotifications(
    bookingDetail: any,
    guest: Guest,
    invoiceAttachmentUrl?: string,
    invoiceFilename?: string,
    paymentUrl?: string | null,
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || 'sudhri@odyssey-resorts.com';

    // Get guest email and name
    const guestEmail = guest.email || '';
    const guestName = this.resolveGuestDisplayName(bookingDetail, guest);

    if (!guestEmail) {
      this.logger.warn(
        'Cannot send booking notification - guest email not found',
        this.context,
        { guestId: guest.guestId },
      );
      return;
    }

    let effectiveInvoiceAttachmentUrl = invoiceAttachmentUrl;
    let effectiveInvoiceFilename = invoiceFilename;
    if (!effectiveInvoiceAttachmentUrl) {
      try {
        const invoice = await this.createAndStoreBookingInvoice(
          bookingDetail,
          guest,
        );
        effectiveInvoiceAttachmentUrl = invoice.invoiceAttachmentUrl;
        effectiveInvoiceFilename = invoice.invoiceFilename;
      } catch (error) {
        this.logger.warn(
          'Could not generate invoice attachment for booking notification',
          this.context,
          {
            bookingCode: bookingDetail.bookingCode || bookingDetail.bookingId,
            error: error instanceof Error ? error.message : String(error),
          },
        );
      }
    }

    const bookingCodeStr = String(
      bookingDetail.bookingCode || bookingDetail.bookingId || '',
    );
    const statusUpper = String(bookingDetail?.status || '').toUpperCase();
    const completedPayments = Array.isArray(bookingDetail?.payments)
      ? bookingDetail.payments.filter(
          (p: any) =>
            String(p?.status || '').toUpperCase() === 'COMPLETED' &&
            p?.isActive !== false,
        )
      : [];
    const totalPaid = completedPayments.reduce(
      (sum: number, p: any) => sum + Number(p?.amount || 0),
      0,
    );
    const totalAmount = Number(
      bookingDetail?.pricing?.totalAmount || bookingDetail?.totalAmount || 0,
    );
    const remainingBalanceRaw =
      bookingDetail?.remainingBalance != null
        ? Number(bookingDetail.remainingBalance)
        : Math.max(0, totalAmount - totalPaid);
    const isPartialPayment = totalPaid > 0.5 && remainingBalanceRaw > 0.5;
    const isUnpaidPending = totalPaid <= 0.5 && remainingBalanceRaw > 0.5;
    const isPaymentPending = isPartialPayment || isUnpaidPending;
    const resolvedPaymentUrl =
      paymentUrl !== undefined
        ? paymentUrl
        : isPaymentPending
          ? await this.resolveInvoicePaymentUrl(bookingDetail)
          : null;

    const confirmationHtml = buildGuestBookingConfirmationEmailHtml(
      this.config,
      bookingDetail,
      guest,
      (bd, g) => this.resolveGuestDisplayName(bd, g),
      {
        isPaymentPending: isUnpaidPending,
        paymentUrl: resolvedPaymentUrl,
      },
    );

    // Guest notification payload (AOAP-branded layout; matches payment-service confirmation styling)
    const guestNotificationPayload = {
      to: [guestEmail],
      bcc: this.notificationBcc,
      type: 'EMAIL',
      subject: isPartialPayment
        ? `Partial Payment Received - Booking #${bookingCodeStr}`
        : isUnpaidPending
          ? `Complete Your Payment - Booking #${bookingCodeStr}`
          : `Booking Confirmation - Booking #${bookingCodeStr}`,
      content: confirmationHtml,
      keywords: {
        guestName,
        bookingCode: bookingCodeStr,
        bookingStatus: bookingDetail.status || 'CONFIRMED',
        totalAmount: bookingDetail.totalAmount?.toFixed(2) || '0.00',
        currency: bookingDetail.pricing?.currency || 'USD',
        totalGuests: bookingDetail.totalGuests || 0,
      },
      withGeneralTemplate: false,
      sendNotificationTo: NotificationSendTypeEnum.CLIENT,
      attachments: effectiveInvoiceAttachmentUrl
        ? [
            {
              filename: effectiveInvoiceFilename
                ? effectiveInvoiceFilename
                : `INV-${bookingDetail.bookingCode || bookingDetail.bookingId}.pdf`,
              url: effectiveInvoiceAttachmentUrl,
              contentType: 'application/pdf',
            },
          ]
        : [],
    };

    // Send guest notification
    this.logger.log(
      'Sending booking confirmation notification to guest',
      this.context,
      { email: guestEmail, bookingCode: bookingDetail.bookingCode },
    );

    axios
      .post(
        `${notificationServiceUrl}/api/notification/send`,
        guestNotificationPayload,
        {
          timeout: 10000,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      )
      .then((response) => {
        this.logger.log(
          'Guest booking confirmation notification sent successfully',
          this.context,
          {
            email: guestEmail,
            bookingCode: bookingDetail.bookingCode,
            response: response.data,
          },
        );
      })
      .catch((error: any) => {
        this.logger.error(
          'Failed to send guest booking confirmation notification',
          error.stack || error.message,
          this.context,
          {
            email: guestEmail,
            bookingCode: bookingDetail.bookingCode,
            error: error.message,
          },
        );
      });

    // Send admin notification using shared booking email template (same pattern as contact/newsletter services)
    this.sendAdminBookingNotification(bookingDetail, guest).catch((error) => {
      this.logger.error(
        'Failed to send admin booking notification',
        error instanceof Error ? error.stack : String(error),
        this.context,
        {
          email: adminEmail,
          bookingCode: bookingDetail.bookingCode || bookingDetail.bookingId,
        },
      );
    });

    // Slack: only when booking is CONFIRMED and payment is fully settled (post-commit).
    sendBookingSlackNotificationInBackground({
      config: this.config,
      logger: this.logger,
      context: this.context,
      bookingDetail,
      guestEmail,
      guestName,
      logContext: { source: 'admin-booking' },
    });
  }

  /**
   * Send email notification with guest profile details when a booking is added
   * @param guest - Guest entity
   * @param profile - Guest profile entity (optional)
   * @param bookingCode - Booking code (optional, when sent from add-booking flow)
   */
  private async sendGuestProfileAccessNotification(
    guest: Guest,
    profile?: GuestProfile | null,
    bookingCode?: string,
  ): Promise<void> {
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

    const adminEmail =
      this.config.get<string>('ADMIN_EMAIL') || 'sudhir@odyssey-resorts.com';

    // Get guest information
    const guestId = guest.guestId || '';
    const email = guest.email || '';
    const mobile = guest.mobile || '';
    const firstName = profile?.firstName || '';
    const lastName = profile?.lastName || '';
    const fullName =
      [firstName, lastName].filter(Boolean).join(' ') ||
      email?.split('@')[0] ||
      'Guest';

    // Format timestamp
    const timestamp = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    // Build email content (add-booking guest profile details with booking code)
    const emailContent = this.buildGuestProfileAccessEmailContent(
      fullName,
      email,
      mobile,
      timestamp,
      bookingCode,
    );

    const notificationPayload = {
      to: [adminEmail],
      bcc: this.notificationBcc,
      type: 'EMAIL',
      subject: bookingCode
        ? `Add Booking - Guest Profile Details (${bookingCode})`
        : 'Add Booking - Guest Profile Details',
      content: emailContent,
      keywords: {
        guestId,
        name: fullName,
        email,
        mobile,
        firstName,
        lastName,
        timestamp,
        bookingCode: bookingCode || '',
      },
      // Use general basic wrapper template for this specific mail.
      withGeneralTemplate: true,
      sendNotificationTo: NotificationSendTypeEnum.ADMIN,
    };

    // Send notification
    this.logger.log(
      'Sending add booking guest profile details notification to admin',
      this.context,
      {
        adminEmail,
        guestId,
        email,
        bookingCode: bookingCode || undefined,
      },
    );

    axios
      .post(
        `${notificationServiceUrl}/api/notification/send`,
        notificationPayload,
        {
          timeout: 10000,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      )
      .then((response) => {
        this.logger.log(
          'Add booking guest profile details notification sent successfully',
          this.context,
          {
            adminEmail,
            guestId,
            response: response.data,
          },
        );
      })
      .catch((error: any) => {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send add booking guest profile details notification',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail,
            notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
          },
        );
      });
  }

  /**
   * Build HTML email content for add-booking guest profile details (with optional booking code)
   */
  private buildGuestProfileAccessEmailContent(
    name: string,
    email: string,
    mobile: string,
    timestamp: string,
    bookingCode?: string,
  ): string {
    const introLine = bookingCode
      ? `Guest profile details for booking <strong>${bookingCode}</strong>.`
      : 'Guest profile details for add booking.';
    const bookingCodeRow = bookingCode
      ? `
                <tr>
                  <td class="label-cell">Booking Code:</td>
                  <td class="value-cell"><strong>${bookingCode}</strong></td>
                </tr>`
      : '';
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              line-height: 1.6; 
              color: #333; 
              margin: 0; 
              padding: 0; 
              background-color: #f4f4f4;
            }
            .container { 
              max-width: 700px; 
              margin: 20px auto; 
              background-color: #ffffff;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .header { 
              background-color: #F59E0B; 
              color: #ffffff;
              padding: 30px 20px; 
              text-align: center;
            }
            .header h2 {
              margin: 0;
              font-size: 24px;
              font-weight: 600;
            }
            .header p {
              margin: 10px 0 0 0;
              font-size: 14px;
              opacity: 0.9;
            }
            .content { 
              padding: 30px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 0;
            }
            table td {
              padding: 15px;
              border: 1px solid #dee2e6;
              vertical-align: top;
            }
            .label-cell {
              background-color: #f8f9fa;
              font-weight: bold;
              color: #495057;
              width: 250px;
            }
            .value-cell {
              background-color: #ffffff;
              color: #212529;
            }
            .footer {
              margin-top: 20px;
              padding-top: 15px;
              border-top: 1px solid #dee2e6;
              color: #6c757d;
              font-size: 12px;
              text-align: center;
            }
            a {
              color: #F59E0B;
              text-decoration: none;
            }
            a:hover {
              text-decoration: underline;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2>Add Booking - Guest Profile Details</h2>
              <p>${introLine}</p>
            </div>
            <div class="content">
              <table>
                ${bookingCodeRow}
                <tr>
                  <td class="label-cell">Name:</td>
                  <td class="value-cell"><strong>${name}</strong></td>
                </tr>
                <tr>
                  <td class="label-cell">Email:</td>
                  <td class="value-cell"><a href="mailto:${email}">${email}</a></td>
                </tr>
                <tr>
                  <td class="label-cell">Mobile:</td>
                  <td class="value-cell"><a href="tel:${mobile}">${mobile}</a></td>
                </tr>
              </table>
              <div class="footer">
                <p>Timestamp: ${timestamp}</p>
                <p style="margin-top: 10px; font-style: italic;">
                  <strong>Note:</strong> This is an automated notification from the admin booking system.
                </p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  /**
   * Generate 6-digit lock codes for all active units of a booking (admin). Uses system config length (default 6).
   */
  async generateLockCodeForBooking(bookingCode: string): Promise<{
    bookingCode: string;
    units: { bookingUnitId: string; lockCode: string }[];
  }> {
    this.logger.log(
      'Generating lock codes for booking via admin',
      this.context,
      {
        bookingCode,
      },
    );
    return this.bookingsRepo.generateLockCodeForBooking(bookingCode);
  }

  /**
   * Set or edit lock code by booking code (admin). Validates bookingCode and lockCode (6 digits, unique), then updates all active units of that booking.
   */
  async setLockCodeByBookingCode(
    bookingCode: string,
    lockCode: string,
  ): Promise<{
    bookingCode: string;
    lockCode: string;
    units: { bookingUnitId: string }[];
  }> {
    this.logger.log(
      'Setting lock code by booking code via admin',
      this.context,
      {
        bookingCode,
        lockCode: lockCode ? '******' : '',
      },
    );
    return this.bookingsRepo.setLockCodeByBookingCode(bookingCode, lockCode);
  }

  /**
   * Generate lock code for a single booking unit by ID
   * @param bookingUnitId Booking unit ID to set lock code for
   * @param lockCode Lock code to set
   * @returns success message
   */
  async generateLockCodeByBookingUnitId(bookingUnitId: string) {
    this.logger.log(
      'Generating lock code by booking unit id via admin',
      this.context,
      {
        bookingUnitId,
      },
    );

    const result =
      await this.bookingsRepo.generateLockCodeForBookingUnit(bookingUnitId);

    this.logger.log('Lock code set successfully', this.context, {
      bookingUnitId,
    });

    return {
      success: true,
      message: 'Lock code set successfully',
      data: result,
    };
  }

  /**
   * Set lock code for a single booking unit by ID
   * @param bookingUnitId Booking unit ID to set lock code for
   * @param lockCode Lock code to set
   * @returns success message
   */
  async setLockCodeByBookingUnitId(bookingUnitId: string, lockCode: string) {
    this.logger.log(
      'Setting lock code by booking unit id via admin',
      this.context,
      {
        bookingUnitId,
        lockCode: lockCode ? '******' : '',
      },
    );

    await this.bookingsRepo.setLockCodeForBookingUnit(bookingUnitId, lockCode);

    this.logger.log('Lock code set successfully', this.context, {
      bookingUnitId,
      lockCode: lockCode ? '******' : '',
    });

    return {
      success: true,
      message: 'Lock code set successfully',
    };
  }

  /**
   * Cancel a booking by admin
   * @param dto - CancelBookingDto containing bookingId and optional cancellationReason
   * @param staffId - Optional staff ID who cancelled the booking
   * @returns Cancelled Booking
   */
  async cancelBooking(
    dto: CancelBookingDto,
    staffId?: string,
  ): Promise<Booking> {
    this.logger.log('Cancelling booking via admin', this.context, {
      bookingId: dto.bookingId,
      cancellationReason: dto.cancellationReason,
      staffId,
    });

    const cancelledBooking = await this.bookingsRepo.cancelBooking(
      dto.bookingId,
      dto.cancellationReason,
      staffId,
    );

    this.logger.log('Booking cancelled successfully', this.context, {
      bookingId: cancelledBooking.bookingId,
      bookingCode: cancelledBooking.bookingCode,
      status: cancelledBooking.status,
    });

    this.sendBookingCancellationNotifications(
      cancelledBooking,
      dto.cancellationReason,
      staffId,
    ).catch((error) => {
      this.logger.error(
        'Failed to send booking cancellation notifications',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { bookingId: cancelledBooking.bookingId },
      );
    });

    return cancelledBooking;
  }

  /**
   * Send cancellation emails to guest and admin after a booking is cancelled.
   */
  private async sendBookingCancellationNotifications(
    cancelledBooking: Booking,
    cancellationReason?: string,
    staffId?: string,
  ): Promise<void> {
    const bookingDetail = await this.bookingsRepo.getBookingDetail(
      cancelledBooking.bookingId,
    );

    const guestProfile = cancelledBooking.guestId
      ? await this.guestsRepo.findGuestProfileByGuestId(
          String(cancelledBooking.guestId),
        )
      : null;
    const guest = guestProfile?.guest;
    const guestEmail =
      guest?.email || String(bookingDetail?.guest?.email || '').trim();
    const guestName = guest
      ? this.resolveGuestDisplayName(bookingDetail, guest)
      : [bookingDetail?.guest?.firstName, bookingDetail?.guest?.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() ||
        guestEmail.split('@')[0] ||
        'Guest';

    const bookingCode = String(
      bookingDetail.bookingCode || bookingDetail.bookingId || '',
    );
    const reason = cancellationReason?.trim() || 'No reason provided';
    const cancelledBy = resolveCancelledByLabel(
      staffId,
      cancelledBooking.updatedBy,
    );

    try {
      if (!this.notificationServiceUrl) {
        this.logger.warn(
          'Notification service URL not configured; skipping cancellation emails',
          this.context,
          { bookingId: cancelledBooking.bookingId },
        );
      } else {
        const bcc = this.notificationBcc ? [this.notificationBcc] : undefined;
        const baseHeaders = {
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' },
        };

        const tasks: Promise<unknown>[] = [];

        if (guestEmail) {
          const guestHtml = buildGuestBookingCancellationEmailHtml(
            this.config,
            bookingDetail,
            guestName,
            reason,
          );
          tasks.push(
            axios.post(
              `${this.notificationServiceUrl}/api/notification/send`,
              {
                to: [guestEmail],
                ...(bcc ? { bcc } : {}),
                type: 'EMAIL',
                subject: `Booking Cancelled - Booking #${bookingCode}`,
                content: guestHtml,
                keywords: {
                  guestName,
                  bookingCode,
                  cancellationReason: reason,
                  status: 'CANCELLED',
                },
                withGeneralTemplate: false,
                sendNotificationTo: NotificationSendTypeEnum.CLIENT,
              },
              baseHeaders,
            ),
          );
        } else {
          this.logger.warn(
            'Guest email not found — skipping cancellation email to client',
            this.context,
            { bookingId: cancelledBooking.bookingId },
          );
        }

        const adminHtml = buildAdminBookingCancellationEmailHtml(
          this.config,
          bookingDetail,
          guestName,
          guestEmail || '—',
          reason,
          cancelledBy,
        );
        tasks.push(
          axios.post(
            `${this.notificationServiceUrl}/api/notification/send`,
            {
              to: [this.adminEmail],
              ...(bcc ? { bcc } : {}),
              type: 'EMAIL',
              subject: `Booking Cancelled - Booking #${bookingCode}`,
              content: adminHtml,
              keywords: {
                guestName,
                bookingCode,
                email: guestEmail || '',
                cancellationReason: reason,
                cancelledBy,
                status: 'CANCELLED',
              },
              withGeneralTemplate: false,
              sendNotificationTo: NotificationSendTypeEnum.ADMIN,
            },
            baseHeaders,
          ),
        );

        await Promise.all(tasks);

        this.logger.log(
          'Booking cancellation emails sent successfully',
          this.context,
          {
            bookingId: cancelledBooking.bookingId,
            bookingCode,
            guestEmail: guestEmail || null,
            adminEmail: this.adminEmail,
          },
        );
      }
    } finally {
      sendBookingCancellationSlackNotificationInBackground({
        config: this.config,
        logger: this.logger,
        context: this.context,
        bookingDetail: bookingDetail as BookingDetailLike,
        guestEmail,
        guestName,
        cancelledBy,
        cancelReason: reason,
        logContext: { source: 'admin-booking-cancel' },
      });
    }
  }

  /**
   * Send email notification to admin for a booking (using general template)
   * Reference implementation based on ContactService.sendAdminNotification
   */
  private async sendAdminBookingNotification(
    bookingDetail: any,
    guest: Guest,
  ): Promise<void> {
    if (this.notificationServiceUrl) {
      try {
        const emailContent = this.buildAdminBookingEmailContent(
          bookingDetail,
          guest,
        );
        const isPartial = isBookingPartiallyPaid(bookingDetail);
        const subject = isPartial
          ? `Partial Payment Received - Booking #${bookingDetail.bookingCode || bookingDetail.bookingId}`
          : `New Booking Created - Booking #${bookingDetail.bookingCode || bookingDetail.bookingId}`;

        await axios.post(
          `${this.notificationServiceUrl}/api/notification/send`,
          {
            to: [this.adminEmail],
            bcc: this.notificationBcc,
            type: 'EMAIL',
            subject,
            content: emailContent,
            keywords: {
              bookingCode:
                bookingDetail.bookingCode || bookingDetail.bookingId || '',
              guestName: this.resolveGuestDisplayName(bookingDetail, guest),
              email: guest.email || '',
              mobile: guest.mobile || '',
              status: bookingDetail.status || 'CONFIRMED',
            },
            withGeneralTemplate: false,
            sendNotificationTo: NotificationSendTypeEnum.ADMIN,
            attachments: [],
          },
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        );

        this.logger.log(
          'Admin booking notification email sent successfully',
          this.context,
          {
            adminEmail: this.adminEmail,
            bookingCode:
              bookingDetail.bookingCode || bookingDetail.bookingId || '',
          },
        );
      } catch (error: any) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        const errorResponse = error?.response?.data || error?.response || null;
        const errorStatus = error?.response?.status || 'N/A';

        this.logger.error(
          'Failed to send booking notification via notification service',
          error instanceof Error ? error.stack : String(error),
          this.context,
          {
            adminEmail: this.adminEmail,
            notificationServiceUrl: this.notificationServiceUrl,
            error: errorMessage,
            statusCode: errorStatus,
            errorResponse: errorResponse,
            requestPayload: {
              to: [this.adminEmail],
              type: 'EMAIL',
              subject: `New Booking Created - Booking #${
                bookingDetail.bookingCode || bookingDetail.bookingId
              }`,
              hasContent: !!this.buildAdminBookingEmailContent(
                bookingDetail,
                guest,
              ),
            },
          },
        );

        // Fallback: log email content for manual sending
        this.logDirectAdminBookingEmail(bookingDetail, guest);
      }
    } else {
      // Fallback: log email content for manual sending
      this.logDirectAdminBookingEmail(bookingDetail, guest);
    }
  }

  /**
   * Fallback method to log booking email content (if notification service is not available)
   */
  private logDirectAdminBookingEmail(bookingDetail: any, guest: Guest): void {
    const emailContent = this.buildAdminBookingEmailContent(
      bookingDetail,
      guest,
    );
    const subject = `New Booking Created - Booking #${
      bookingDetail.bookingCode || bookingDetail.bookingId
    }`;

    this.logger.log(
      'Admin booking email notification (direct fallback)',
      this.context,
      {
        to: this.adminEmail,
        subject,
        content: emailContent,
      },
    );
  }

  /**
   * Build HTML email content for admin booking notification
   * Reference implementation based on ContactService.buildEmailContent
   */
  private buildAdminBookingEmailContent(
    bookingDetail: any,
    guest: Guest,
  ): string {
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const submissionDate = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const guestName = this.resolveGuestDisplayName(bookingDetail, guest);
    const webBaseUrl =
      this.config.get<string>('WEB_BASE_URL') ||
      this.config.get<string>('FRONTEND_URL') ||
      'http://localhost:3000';
    const base = String(webBaseUrl).replace(/\/$/, '');
    const rawLogo = String(
      this.config.get<string>('AOAP_LOGO_PATH') ||
        this.config.get<string>('AOAP_INVOICE_LOGO_PATH') ||
        this.config.get<string>('EMAIL_LOGO_URL') ||
        '',
    ).trim();
    const logoMailUrl = /^https?:\/\//i.test(rawLogo)
      ? rawLogo
      : `${base}/images/AOA-icon-blk-text-transparent.webp`;
    const checkInDate = bookingDetail.checkInDate
      ? new Date(bookingDetail.checkInDate).toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        })
      : '-';
    const checkOutDate = bookingDetail.checkOutDate
      ? new Date(bookingDetail.checkOutDate).toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        })
      : '-';

    const totalAmount =
      bookingDetail.totalAmount != null
        ? Number(bookingDetail.totalAmount).toFixed(2)
        : '0.00';
    const currency = bookingDetail.pricing?.currency || 'USD';
    const isPartialPayment = isBookingPartiallyPaid(bookingDetail);
    const adminPaymentDetailsHtml = buildAdminBookingPaymentDetailsHtml(
      bookingDetail,
      currency,
    );
    const notificationKicker = isPartialPayment
      ? 'Partial payment notification'
      : 'Booking notification';
    const notificationTitle = isPartialPayment
      ? 'Partial payment<br/><span style="color:#F59E0B; font-style:italic; font-weight:700;">received.</span>'
      : 'New booking<br/>is <span style="color:#F59E0B; font-style:italic; font-weight:700;">created.</span>';
    const notificationIntro = isPartialPayment
      ? 'A guest completed a partial payment on this booking. Review the payment breakdown below and collect the remaining balance.'
      : 'A booking was created from admin panel. Review the booking snapshot below.';
    const headerStatusLabel = isPartialPayment
      ? 'Partial Payment Received'
      : 'New Booking Created';
    const pricing = bookingDetail.pricing || {};
    const subtotal = Number(pricing.subtotal ?? 0);
    const petFee = getPetFeeAmount(pricing);
    const taxAmount = getTaxAmount(pricing);
    const fmtPricing = (value: number) =>
      Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    const petFeeLabel = buildPetFeeLineLabelFromTotal(
      getLineItemsForPetFeeLabel(bookingDetail),
      petFee,
    );
    const petFeeRowHtml =
      petFee > 0
        ? `<tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">${esc(petFeeLabel)}</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(currency)} ${esc(fmtPricing(petFee))}</td>
            </tr>`
        : '';
    const totalGuests = bookingDetail.totalGuests || 0;

    const formatDateForDisplay = (date: Date | string) => {
      if (!date) return 'N/A';
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    };

    const units = Array.isArray(bookingDetail.units) ? bookingDetail.units : [];
    const unitNames = units
      .map((u: any) => String(u?.unit?.name || u?.unit?.unitCode || '').trim())
      .filter(Boolean);

    const unitsHtml = units
      .map((unit: any) => {
        const productName = unit.product?.name || 'Product';
        const unitName = unit.unit?.name || unit.unit?.unitCode || 'Unit';
        const startDate = unit.startDate
          ? formatDateForDisplay(unit.startDate)
          : 'N/A';
        const endDate = unit.endDate
          ? formatDateForDisplay(unit.endDate)
          : 'N/A';
        const guestsCount = unit.guestsCount || 0;
        const quantity = unit.quantity || 1;
        const attr = unit.attribute ?? {};
        const attrParts: string[] = [];
        if (attr.adult != null) attrParts.push(`adult: ${attr.adult}`);
        if (attr.child != null) attrParts.push(`child: ${attr.child}`);
        if (attr.pet != null) attrParts.push(`pet: ${attr.pet}`);
        const attrLine = attrParts.length ? ` | ${attrParts.join(', ')}` : '';
        return `
          <tr>
            <td style="padding:10px; border-top:1px solid #E5E7EB; font-size:12px; color:#1f2937; font-weight:600;">${esc(productName)} - ${esc(unitName)}</td>
            <td style="padding:10px; border-top:1px solid #E5E7EB; font-size:12px; color:#6b7280;">${esc(startDate)} to ${esc(endDate)}</td>
            <td style="padding:10px; border-top:1px solid #E5E7EB; font-size:12px; color:#1f2937; text-align:right;">${guestsCount} guest(s), qty ${quantity}${esc(attrLine)}</td>
          </tr>`;
      })
      .join('');

    return `
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>New booking created</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;0,700;1,700&family=Poppins:ital,wght@0,400;0,600;0,700&display=swap" rel="stylesheet" />
  </head>
  <body style="margin:0; padding:20px 14px; background-color:#F9FAFB; font-family:'Poppins','Montserrat',-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif; color:#1f2937;">
    <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E7EB; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      <div style="padding:20px 22px 24px;">
        <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:14px;">
          <tr>
            <td style="vertical-align:middle;">
              <img src="${esc(logoMailUrl)}" alt="America's Outdoor Adventure Park" width="200" height="52" style="display:block; max-width:200px; height:auto; border:0;" />
            </td>
            <td style="text-align:right; vertical-align:middle; font-size:11px; font-weight:600; color:#F59E0B; letter-spacing:0.02em; white-space:nowrap;">
              <span style="color:#F59E0B; font-size:12px; line-height:0; vertical-align:middle;">●</span> ${esc(headerStatusLabel)}
            </td>
          </tr>
        </table>

        <p style="margin:0 0 6px 0; font-size:9px; letter-spacing:0.14em; color:#9ca3af; text-transform:uppercase;">${esc(notificationKicker)}</p>
        <h1 style="margin:0; font-size:32px; line-height:1.08; font-weight:700; color:#1f2937; letter-spacing:-0.03em;">
          ${notificationTitle}
        </h1>
        <p style="margin:12px 0 16px 0; font-size:13px; color:#6b7280; line-height:1.55;">
          ${esc(notificationIntro)}
        </p>

        ${adminPaymentDetailsHtml}

        <div style="background:#FEF3C7; border-radius:8px; padding:12px 16px; margin-bottom:12px; border:1px solid #E5E7EB;">
          <table role="presentation" style="width:100%; border-collapse:collapse;">
            <tr>
              <td style="padding:0; vertical-align:middle;">
                <p style="margin:0; font-size:9px; letter-spacing:0.14em; color:#9ca3af; text-transform:uppercase;">Booking code</p>
              </td>
              <td style="padding:0; text-align:right; vertical-align:middle;">
                <p style="margin:0; font-size:15px; font-weight:700; letter-spacing:0.06em; color:#1f2937; text-transform:uppercase;">${esc(bookingDetail.bookingCode || bookingDetail.bookingId || '')}</p>
              </td>
            </tr>
          </table>
        </div>

        <div style="border:1px solid #E5E7EB; border-radius:8px; padding:12px 14px; margin-bottom:14px; background:#FFFFFF;">
          <table role="presentation" style="width:100%; border-collapse:collapse;">
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280;">Guest</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; font-weight:700;">${esc(guestName)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Email</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(guest.email || 'N/A')}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Mobile</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(guest.mobile || 'N/A')}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Stay</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(checkInDate)} to ${esc(checkOutDate)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Units</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(unitNames.length ? [...new Set(unitNames)].join(', ') : 'N/A')}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Guests</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${totalGuests}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Subtotal</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(currency)} ${esc(fmtPricing(subtotal))}</td>
            </tr>
            ${petFeeRowHtml}
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Taxes</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(currency)} ${esc(fmtPricing(taxAmount))}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Total</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB; font-weight:700;">${esc(currency)} ${esc(totalAmount)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">Status</td>
              <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB;">${esc(bookingDetail.status || 'CONFIRMED')}</td>
            </tr>
          </table>
        </div>

        <p style="margin:12px 0 0 0; font-size:10px; color:#6b7280; text-align:center;">
          Created at: ${esc(submissionDate)}<br/>
          This is an automated notification from the admin booking system.
        </p>
      </div>
    </div>
  </body>
</html>
    `;
  }

  private resolveGuestDisplayName(bookingDetail: any, guest: Guest): string {
    const candidates: Array<{ first?: string | null; last?: string | null }> = [
      { first: guest?.profile?.firstName, last: guest?.profile?.lastName },
      {
        first: bookingDetail?.guest?.firstName,
        last: bookingDetail?.guest?.lastName,
      },
      {
        first: bookingDetail?.units?.[0]?.guests?.[0]?.firstName,
        last: bookingDetail?.units?.[0]?.guests?.[0]?.lastName,
      },
    ];

    for (const c of candidates) {
      const fullName = `${c.first || ''} ${c.last || ''}`.trim();
      if (fullName) return fullName;
    }
    return guest?.email?.split('@')[0] || 'Guest';
  }

  /**
   * update booking status
   */
  async updateBookingStatus(dto: UpdateBookingStatusDto) {
    this.logger.log('Creating booking history record...', this.context, {
      bookingIds: dto.bookingIds,
      notes: dto.notes,
      bookingStatus: dto.bookingStatus,
    });

    // update booking status
    await this.bookingStatusService.updateBookingStatus({
      bookingIds: dto.bookingIds,
      bookingStatus: dto.bookingStatus,
      notes: dto.notes,
    });

    this.logger.log('Booking history record created', this.context, {
      bookingIds: dto.bookingIds,
      bookingStatus: dto.bookingStatus,
      notes: dto.notes,
    });

    return {
      success: true,
      message: 'Booking history record created',
    };
  }

  /**
   * Send email notification to customer with booking details
   */
  async sendBookingDetails(dto: SendBookingDetailsDto) {
    this.logger.log(
      'Started sending booking details to guest...',
      this.context,
    );

    this.logger.log('Fetching booking details...', this.context);
    const booking = await this.bookingsRepo.getBookingDetail(dto.bookingId);
    this.logger.log('Booking details found', this.context, { booking });

    if (!booking.guestId) {
      throw new BadRequestException('No guest data present in booking');
    }

    this.logger.log('Finding guest details...', this.context);
    const guest = await this.guestsRepo.validateUserById(booking.guestId);
    this.logger.log('Guest details found', this.context, { guest });

    if (guest === null) {
      throw new NotFoundException('Guest not found');
    }

    this.logger.log('Sending booking details...', this.context);
    await this.sendBookingNotifications(booking, guest);
    this.logger.log('Booking details sent successfully', this.context);

    return {
      success: true,
      message: 'Booking details send successfully',
    };
  }

  /**
   * Generates invoice PDF for a booking code and upserts private S3 (INV-{bookingCode}.pdf).
   * Used by payment confirmation emails and guest download before stored copy exists.
   */
  async generateBookingInvoiceTempByCode(
    bookingCode: string,
    paymentUrl?: string | null,
  ): Promise<{
    buffer: Buffer;
    filename: string;
    contentType: string;
  }> {
    const safeCode = String(bookingCode || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!safeCode) {
      throw new BadRequestException('Invalid booking code');
    }

    const bookingDetail =
      await this.bookingsRepo.getBookingDetailByCode(safeCode);
    if (!bookingDetail) {
      throw new NotFoundException(
        `Booking not found for booking code ${bookingCode}`,
      );
    }

    if (!bookingDetail.guestId) {
      throw new NotFoundException(
        `Guest not linked for booking code ${bookingCode}`,
      );
    }

    const guest = await this.guestsRepo.validateUserById(bookingDetail.guestId);
    if (!guest) {
      throw new NotFoundException(
        `Guest not found for booking code ${bookingCode}`,
      );
    }

    const pdfBuffer = await this.generateBookingInvoicePdf(
      bookingDetail,
      guest,
      paymentUrl,
    );
    const { invoiceFilename } = await this.putBookingInvoicePdfOnS3(
      bookingDetail,
      pdfBuffer,
    );

    return {
      buffer: pdfBuffer,
      filename: invoiceFilename,
      contentType: 'application/pdf',
    };
  }

  /**
   * Payment type and checkout URL for booking confirmation / public detail flows.
   * paymentUrl is generated when booking status is PARTIALLY_CONFIRMED or payments
   * show a partial deposit with remaining balance; null when fully paid / CONFIRMED.
   */
  async getConfirmationPaymentInfo(bookingDetail: any): Promise<{
    paymentType: 'partial' | 'full';
    paymentUrl: string | null;
  }> {
    const bookingStatus = String(bookingDetail?.status ?? '').toUpperCase();
    const isPartiallyConfirmed =
      bookingStatus === BookingStatusEnum.PARTIALLY_CONFIRMED;
    const isPartialPaid = isBookingPartiallyPaid(bookingDetail);
    const isPartial = isPartiallyConfirmed || isPartialPaid;
    const paymentType = isPartial ? 'partial' : 'full';
    const { balanceDue } = resolveBookingPaymentTotals(bookingDetail);

    if (balanceDue <= 0.5 || bookingStatus === BookingStatusEnum.CONFIRMED) {
      return { paymentType: 'full', paymentUrl: null };
    }

    if (!isPartial) {
      return { paymentType, paymentUrl: null };
    }

    const paymentUrl = await this.resolvePartialPaymentUrl(bookingDetail);
    return { paymentType: 'partial', paymentUrl };
  }

  /**
   * Stripe checkout URL for the remaining balance on partially paid bookings.
   * Uses bookingId checkout (works without cartId) for admin / legacy bookings.
   */
  private async resolvePartialPaymentUrl(
    bookingDetail: any,
  ): Promise<string | null> {
    const bookingStatus = String(bookingDetail?.status ?? '').toUpperCase();
    const isPartiallyConfirmed =
      bookingStatus === BookingStatusEnum.PARTIALLY_CONFIRMED;
    const isPartialPaid = isBookingPartiallyPaid(bookingDetail);

    if (!isPartiallyConfirmed && !isPartialPaid) {
      return null;
    }

    const existing = this.getExistingInvoicePaymentUrl(bookingDetail);
    if (existing) return existing;

    return this.resolveInvoicePaymentUrl(bookingDetail);
  }

  /**
   * PUBLIC: Fetch booking details by booking code (no auth).
   * Returns booking detail plus basic guest info for use by other services.
   */
  async getPublicBookingDetailByCode(bookingCode: string): Promise<{
    booking: any;
    guest: {
      guestId: string;
      email: string | null;
      mobile: string | null;
      firstName: string | null;
      lastName: string | null;
    } | null;
    partialPaymentUrl?: string | null;
  }> {
    const safeCode = String(bookingCode || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!safeCode) {
      throw new BadRequestException('Invalid booking code');
    }

    const bookingDetail =
      await this.bookingsRepo.getBookingDetailByCode(safeCode);
    if (!bookingDetail) {
      throw new NotFoundException(
        `Booking not found for booking code ${bookingCode}`,
      );
    }

    let guestSummary: {
      guestId: string;
      email: string | null;
      mobile: string | null;
      firstName: string | null;
      lastName: string | null;
    } | null = null;

    if (bookingDetail.guestId) {
      const guest = await this.guestsRepo.validateUserById(
        bookingDetail.guestId,
      );
      if (guest) {
        guestSummary = {
          guestId: guest.guestId,
          email: guest.email ?? null,
          mobile: guest.mobile ?? null,
          firstName: guest.profile?.firstName ?? null,
          lastName: guest.profile?.lastName ?? null,
        };
      }
    }

    const partialPaymentUrl =
      await this.resolvePartialPaymentUrl(bookingDetail);
    const booking =
      partialPaymentUrl != null
        ? {
            ...this.enrichBookingDetailWithPaymentUrl(
              bookingDetail,
              partialPaymentUrl,
            ),
            partialPaymentUrl,
          }
        : bookingDetail;

    return {
      booking,
      guest: guestSummary,
      ...(partialPaymentUrl ? { partialPaymentUrl } : {}),
    };
  }

  async getActiveBookingsList() {
    this.logger.log('Attempting to find bookings list...', this.context);

    const data = await this.bookingDetailsRepo.getBookingsList({
      bookingStatus: [
        BookingStatusEnum.CONFIRMED,
        BookingStatusEnum.CHECKED_IN,
      ],
    });

    this.logger.log('Found bookings list successfully', this.context);

    return {
      success: true,
      message: 'Found bookings list successfully',
      data,
    };
  }

  async getBookingGuestsList(bookingId: string) {
    this.logger.log('Attempting to find booking guests list...', this.context);

    const data = await this.bookingDetailsRepo.getBookingGuestsList(bookingId);

    this.logger.log('Found booking guests list successfully', this.context);

    return {
      success: true,
      message: 'Found booking guests list successfully',
      data,
    };
  }

  async createAdminHoldBooking(dto: CreateAdminHoldBookingDto) {
    this.logger.log('Attempting to create booking admin hold...', this.context);

    await this.bookingAdminHoldRepo.createAdminHoldBooking(dto);

    this.logger.log('Created admin hold booking successfully', this.context);

    return {
      success: true,
      message: 'Created admin hold booking successfully',
    };
  }

  async updateAdminHoldBooking(
    adminHoldBookingId: string,
    dto: CreateAdminHoldBookingDto,
  ) {
    this.logger.log('Attempting to update booking admin hold...', this.context);

    await this.bookingAdminHoldRepo.updateAdminHoldBooking(
      adminHoldBookingId,
      dto,
    );

    this.logger.log('Updated admin hold booking successfully', this.context);

    return {
      success: true,
      message: 'Updated admin hold booking successfully',
    };
  }

  async deleteAdminHoldBooking(
    adminHoldBookingId: string,
    dto: DeleteAdminHoldBookingDto,
  ) {
    this.logger.log(
      'Attempting to cancel/delete booking admin hold...',
      this.context,
    );

    await this.bookingAdminHoldRepo.deleteAdminHoldBooking(
      adminHoldBookingId,
      dto,
    );

    this.logger.log(
      'Cancelled/Deleted admin hold booking successfully',
      this.context,
    );

    return {
      success: true,
      message: 'Cancelled/Deleted admin hold booking successfully',
    };
  }

  async fetchBookingHistoryById(bookingId: string, dto: FindBookingHistoryDto) {
    this.logger.log(
      'Attempting to fetch booking history by id...',
      this.context,
      {
        bookingId,
      },
    );

    const result = await this.bookingHistoryRepo.getBookingHistoryById(
      bookingId,
      dto,
    );

    const data = result.bookingHistories || [];
    const total = result.total || 0;

    this.logger.log(
      'Fetched booking history successfully by id',
      this.context,
      {
        length: data?.length,
        total,
      },
    );

    return {
      success: true,
      message: 'Fetched booking history successfully',
      data,
      total,
    };
  }

  async fetchBookingHistoryByCode(
    bookingCode: string,
    dto: FindBookingHistoryDto,
  ) {
    this.logger.log(
      'Attempting to fetch booking history by code...',
      this.context,
      {
        bookingCode,
      },
    );

    const result = await this.bookingHistoryRepo.getBookingHistoryByCode(
      bookingCode,
      dto,
    );

    const data = result.bookingHistories || [];
    const total = result.total || 0;

    this.logger.log(
      'Fetched booking history successfully by code',
      this.context,
      {
        length: data?.length,
        total,
      },
    );

    return {
      success: true,
      message: 'Fetched booking history successfully',
      data,
      total,
    };
  }
}
