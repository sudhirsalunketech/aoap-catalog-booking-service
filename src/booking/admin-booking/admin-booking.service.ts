import {
  AdminBookingCheckGuestDto,
  AdminBookingGuestDto,
  AdminBookingGuestResponseDto,
  Guest,
  GuestProfile,
  GuestsRepo,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // UsersServiceRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DeepPartial } from 'typeorm';

@Injectable()
export class AdminBookingService {
  private readonly context = AdminBookingService.name;

  constructor(
    private readonly guestsRepo: GuestsRepo,
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // private readonly staffRepo: UsersServiceRepo,
    private readonly logger: WinstonLogger,
  ) {}

  /**
   * Check if guest exists by email or mobile
   * @param dto - AdminBookingCheckGuestDto containing email or mobile
   * @returns Guest data with profile if found, null otherwise
   */
  async checkGuest(dto: AdminBookingCheckGuestDto): Promise<Guest | null> {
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

    if (guest) {
      this.logger.log('Guest found for admin booking', this.context, {
        guestId: guest.guestId,
        email: guest.email,
        mobile: guest.mobile,
      });
    } else {
      this.logger.log('Guest not found for admin booking', this.context, {
        email: dto.email,
        mobile: dto.mobile,
      });
    }

    return guest;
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
      { email: normalizedEmail, mobile: normalizedMobile },
    );

    // Check if guest exists by email or mobile
    let existingGuest: Guest | null = null;

    // First check by email
    if (normalizedEmail) {
      existingGuest =
        await this.guestsRepo.validateUserByEmail(normalizedEmail);
    }

    // If not found by email, check by mobile
    if (!existingGuest && normalizedMobile) {
      existingGuest =
        await this.guestsRepo.validateUserByMobile(normalizedMobile);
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

    return response;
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
}
