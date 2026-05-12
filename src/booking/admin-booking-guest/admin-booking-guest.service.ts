import {
  BookingsRepo,
  BookingGuestsRepo,
  CreateBookingGuestDto,
  UpdateBookingGuestDto,
  BookingGuest,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class AdminBookingGuestService {
  private readonly context = AdminBookingGuestService.name;

  constructor(
    private readonly bookingGuestsRepo: BookingGuestsRepo,
    private readonly bookingsRepo: BookingsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  /**
   * Create a new booking guest
   * @param dto - CreateBookingGuestDto containing guest information
   * @returns Created BookingGuest
   */
  async createBookingGuest(dto: CreateBookingGuestDto): Promise<BookingGuest> {
    this.logger.log('Creating booking guest', this.context, {
      bookingUnitId: dto.bookingUnitId,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone,
      type: dto.type,
      createdBy: dto.createdBy,
    });

    try {
      const bookingGuest = await this.bookingGuestsRepo.createBookingGuest(dto);

      this.logger.log('Booking guest created successfully', this.context, {
        bookingGuestId: bookingGuest.bookingGuestId,
        bookingUnitId: bookingGuest.bookingUnitId,
        firstName: bookingGuest.firstName,
        lastName: bookingGuest.lastName,
        email: bookingGuest.email,
        phone: bookingGuest.phone,
        type: bookingGuest.type,
        isActive: bookingGuest.isActive,
        waiverSigned: bookingGuest.waiverSigned,
        createdAt: bookingGuest.createdAt,
        createdBy: bookingGuest.createdBy,
      });

      return bookingGuest;
    } catch (error) {
      this.logger.error(
        'Failed to create booking guest',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { dto },
      );
      throw error;
    }
  }

  /**
   * Update an existing booking guest
   * @param dto - UpdateBookingGuestDto containing guest information to update
   * @returns Updated BookingGuest
   */
  async updateBookingGuest(dto: UpdateBookingGuestDto): Promise<BookingGuest> {
    this.logger.log('Updating booking guest', this.context, {
      bookingGuestId: dto.bookingGuestId,
      updates: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        type: dto.type,
        isActive: dto.isActive,
        waiverSigned: dto.waiverSigned,
        updatedBy: dto.updatedBy,
        bookingUnitId: dto.bookingUnitId,
      },
    });

    try {
      const bookingGuest = await this.bookingGuestsRepo.updateBookingGuest(dto);

      this.logger.log('Booking guest updated successfully', this.context, {
        bookingGuestId: bookingGuest.bookingGuestId,
        bookingUnitId: bookingGuest.bookingUnitId,
        firstName: bookingGuest.firstName,
        lastName: bookingGuest.lastName,
        email: bookingGuest.email,
        phone: bookingGuest.phone,
        type: bookingGuest.type,
        isActive: bookingGuest.isActive,
        waiverSigned: bookingGuest.waiverSigned,
        updatedAt: bookingGuest.updatedAt,
        updatedBy: bookingGuest.updatedBy,
      });

      return bookingGuest;
    } catch (error) {
      this.logger.error(
        'Failed to update booking guest',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { dto },
      );
      throw error;
    }
  }

  /**
   * Get booking guest by ID
   * @param bookingGuestId - Booking guest ID
   * @returns BookingGuest
   */
  async getBookingGuest(bookingGuestId: string): Promise<BookingGuest> {
    this.logger.log('Getting booking guest by ID', this.context, {
      bookingGuestId,
    });

    try {
      const bookingGuest =
        await this.bookingGuestsRepo.findById(bookingGuestId);

      if (!bookingGuest) {
        this.logger.warn('Booking guest not found', this.context, {
          bookingGuestId,
        });
        throw new NotFoundException(
          `Booking guest with ID ${bookingGuestId} not found`,
        );
      }

      this.logger.log('Booking guest retrieved successfully', this.context, {
        bookingGuestId: bookingGuest.bookingGuestId,
        bookingUnitId: bookingGuest.bookingUnitId,
        firstName: bookingGuest.firstName,
        lastName: bookingGuest.lastName,
        email: bookingGuest.email,
        phone: bookingGuest.phone,
        type: bookingGuest.type,
        isActive: bookingGuest.isActive,
        waiverSigned: bookingGuest.waiverSigned,
      });

      return bookingGuest;
    } catch (error) {
      this.logger.error(
        'Failed to get booking guest',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { bookingGuestId },
      );
      throw error;
    }
  }

  /**
   * Get all booking guests for a booking unit
   * @param bookingUnitId - Booking unit ID
   * @returns Array of BookingGuest
   */
  async getBookingGuestsByUnit(bookingUnitId: string): Promise<BookingGuest[]> {
    this.logger.log('Getting booking guests by unit', this.context, {
      bookingUnitId,
    });

    try {
      const bookingGuests =
        await this.bookingGuestsRepo.findByBookingUnitId(bookingUnitId);

      this.logger.log('Booking guests retrieved successfully', this.context, {
        bookingUnitId,
        count: bookingGuests.length,
      });

      return bookingGuests;
    } catch (error) {
      this.logger.error(
        'Failed to get booking guests by unit',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { bookingUnitId },
      );
      throw error;
    }
  }

  /**
   * Get guests grouped by booking unit for a booking (by booking code).
   * Returns bookingId, bookingCode, and list of units each with bookingUnitName,
   * bookedForGuests (capacity), and guests array. Response shape matches UI:
   * e.g. 4 guests booked → bookedForGuests: 4; 5 guests → bookedForGuests: 5.
   */
  async getGuestsByBookingCode(bookingCode: string): Promise<{
    bookingId: string;
    bookingCode: string;
    units: Array<{
      bookingUnitId: string;
      bookingUnitName: string;
      bookedForGuests: number;
      startDate?: string | null;
      endDate?: string | null;
      guests: BookingGuest[];
    }>;
  }> {
    this.logger.log('Getting guests by booking code', this.context, {
      bookingCode,
    });

    const booking = await (
      this.bookingsRepo as any
    ).findOneByCodeWithUnitsAndGuests(bookingCode);

    if (!booking) {
      throw new NotFoundException(`Booking with code ${bookingCode} not found`);
    }

    const units = (booking.units || []).map((u: any) => {
      const productName = u.product?.name ?? '';
      const unitName = u.unit?.name ?? u.unit?.unitCode ?? '';
      const bookingUnitName =
        productName && unitName
          ? `${productName} - ${unitName}`
          : productName || unitName || 'Unit';
      const quantity = Number(u.quantity) ?? 1;
      const guestsCount = Number(u.guestsCount) ?? 1;
      const bookedForGuests = Math.max(1, Math.round(quantity * guestsCount));

      return {
        bookingUnitId: String(u.bookingUnitId),
        bookingUnitName,
        bookedForGuests,
        startDate: u.startDate
          ? new Date(u.startDate).toISOString().split('T')[0]
          : null,
        endDate: u.endDate
          ? new Date(u.endDate).toISOString().split('T')[0]
          : null,
        guests: (u.guests || []).filter((g: any) => g.isActive !== false),
      };
    });

    return {
      bookingId: String(booking.bookingId),
      bookingCode: booking.bookingCode,
      units,
    };
  }
}
