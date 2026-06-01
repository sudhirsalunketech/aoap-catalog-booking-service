import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdminGuestAddressDto {
  @ApiPropertyOptional({ example: '123 Main St' })
  addressLine1: string | null;

  @ApiPropertyOptional({ example: 'Apt 4' })
  addressLine2: string | null;

  @ApiPropertyOptional({ example: 'Austin' })
  city: string | null;

  @ApiPropertyOptional({ example: 'TX' })
  state: string | null;

  @ApiPropertyOptional({ example: 'USA' })
  country: string | null;

  @ApiPropertyOptional({ example: '78701' })
  postalCode: string | null;
}

export class AdminGuestBookingsGuestDto {
  @ApiProperty({ example: '2' })
  guestId: string;

  @ApiProperty({ example: 'sudhir.salunke.tech@gmail.com' })
  email: string | null;

  @ApiProperty({ example: '+91996656566' })
  mobile: string | null;

  @ApiProperty({ example: 'Sudhir' })
  firstName: string | null;

  @ApiProperty({ example: 'Salunke' })
  lastName: string | null;

  @ApiPropertyOptional({ example: 'MALE', enum: ['MALE', 'FEMALE', 'OTHER'] })
  gender: string | null;

  @ApiPropertyOptional({
    example: '1990-05-15',
    description: 'Date of birth (YYYY-MM-DD)',
  })
  dob: string | null;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/guests/2/profile.jpg',
    description: 'Guest profile picture URL',
  })
  profilePicUrl: string | null;

  @ApiProperty({ example: 'Active', enum: ['Active', 'Inactive'] })
  status: 'Active' | 'Inactive';

  @ApiProperty({ example: true })
  isActive: boolean;

  @ApiProperty({ example: true })
  isRegistered: boolean;

  @ApiProperty({ example: true })
  isEmailVerified: boolean;

  @ApiProperty({ example: false })
  isMobileVerified: boolean;

  @ApiProperty({ type: AdminGuestAddressDto })
  address: AdminGuestAddressDto;
}

export class AdminGuestSpendAndCreditsDto {
  @ApiProperty({
    example: 1120.0,
    description: 'Sum of completed booking payments for this guest',
  })
  totalSpend: number;

  @ApiProperty({
    example: 0,
    description: 'From guest profile preferences when configured, else 0',
  })
  availableCredits: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}

export class AdminGuestBookingRequestItemDto {
  @ApiProperty({ example: '42' })
  bookingRequestId: string;

  @ApiProperty({ example: '123456789' })
  bookingId: string;

  @ApiPropertyOptional({ example: 'Q2BR9N' })
  bookingCode: string | null;

  @ApiProperty({ example: 'Extra Towels' })
  bookingRequestSubject: string;

  @ApiPropertyOptional({
    example: 'Could you please provide 2 extra towels on arrival?',
  })
  bookingRequestMessage: string | null;

  @ApiProperty({
    example: 'PENDING',
    enum: ['PENDING', 'CONFIRMED', 'CANCELLED'],
  })
  bookingRequestStatus: string;

  @ApiProperty({ example: 'SPECIAL', enum: ['SPECIAL', 'NORMAL'] })
  bookingRequestType: string;

  @ApiProperty({ example: 'Guest' })
  bookingRequestRaiseType: string;

  @ApiProperty({ example: '2024-05-10T10:15:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2024-05-10T10:15:00.000Z' })
  updatedAt: string;
}

export class AdminGuestBookingFinancialsDto {
  @ApiProperty({ example: { 'Sub Total': 1000 } })
  subtotal: Record<string, number | string>;

  @ApiPropertyOptional({ example: { 'Pet Fee': 95 } })
  pet_fee?: Record<string, number | string>;

  @ApiProperty({ example: { Taxes: 100 } })
  taxAmount: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Service Fee': 50 } })
  serviceFee: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Discount Amount': 0 } })
  discountAmount: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Loyalty Points': 0 } })
  loyaltyPoints: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Total Amount': 1245 } })
  totalAmount: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Paid Amount': 1245 } })
  paidAmount: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Balance Due': 0 } })
  balanceDue: Record<string, number | string>;

  @ApiProperty({ example: { 'Unit Currency': 'USD' } })
  currency: Record<string, number | string>;
}

export class AdminGuestBookingItemDto {
  @ApiProperty({ example: 'Trackside Bunk House' })
  title: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['https://example.com/images/bunkhouse.jpg'],
  })
  imageUrls?: string[];

  @ApiPropertyOptional({ type: [String], example: ['Weekend Package'] })
  packageNames?: string[];

  @ApiPropertyOptional({ type: [String], example: ['201'] })
  bundleProductIds?: string[];

  @ApiProperty({ example: 4 })
  guestsCount: number;

  @ApiProperty({ example: 3 })
  nights: number;

  @ApiProperty({ example: 4 })
  days: number;

  @ApiProperty({ example: 'Fri May 20 2026' })
  checkIn: string;

  @ApiProperty({ example: 'Mon May 23 2026' })
  checkOut: string;

  @ApiProperty({ example: 4 })
  adultsCount: number;

  @ApiProperty({ example: 0 })
  childrenCount: number;

  @ApiProperty({ example: '1000' })
  price: string;

  @ApiProperty({ example: 1 })
  quantity: number;
}

export class AdminGuestBookingSummaryDto {
  @ApiProperty({ example: 123456789 })
  bookingId: number;

  @ApiPropertyOptional({ example: 'A1B2C3' })
  bookingCode?: string;

  @ApiProperty({ example: 'CONFIRMED' })
  status: string;

  @ApiProperty({ example: '2026-05-20T00:00:00.000Z' })
  checkInDate: Date;

  @ApiProperty({ example: '2026-05-23T00:00:00.000Z' })
  checkOutDate: Date;

  @ApiPropertyOptional({ example: '3:00 PM' })
  checkInTime?: string;

  @ApiPropertyOptional({ example: '11:00 AM' })
  checkOutTime?: string;

  @ApiProperty({ example: '2026-05-27T00:00:00.000Z' })
  currentDate: Date;

  @ApiProperty({
    example: 3,
    description: 'Days from today until check-in (negative = already started)',
  })
  daysUntilCheckIn: number;

  @ApiProperty({ example: 4 })
  totalGuests: number;

  @ApiProperty({ example: 3 })
  nights: number;

  @ApiProperty({ example: 4 })
  days: number;

  @ApiProperty({ example: true })
  isBalancePaid: boolean;

  @ApiProperty({ type: AdminGuestBookingFinancialsDto })
  financials: AdminGuestBookingFinancialsDto;

  @ApiProperty({ example: 124 })
  rewardPointsEarned: number;

  @ApiProperty({ type: [AdminGuestBookingItemDto] })
  items: AdminGuestBookingItemDto[];
}

export class AdminGuestBookingsDataDto {
  @ApiProperty({ type: [AdminGuestBookingSummaryDto] })
  activeBookings: AdminGuestBookingSummaryDto[];

  @ApiProperty({ type: [AdminGuestBookingSummaryDto] })
  upcomingBookings: AdminGuestBookingSummaryDto[];

  @ApiProperty({ type: [AdminGuestBookingSummaryDto] })
  pastBookings: AdminGuestBookingSummaryDto[];
}

export class AdminGuestBookingsSummaryCountsDto {
  @ApiProperty({ example: 1 })
  activeCount: number;

  @ApiProperty({ example: 1 })
  upcomingCount: number;

  @ApiProperty({ example: 2 })
  pastCount: number;

  @ApiProperty({ example: 4 })
  totalCount: number;

  @ApiProperty({ example: 2 })
  bookingRequestsCount: number;
}

/** GET /admin/booking/guest/:guestId/bookings — full admin guest detail response */
export class AdminGuestBookingsSummaryResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Guest bookings retrieved successfully' })
  message: string;

  @ApiProperty({ type: AdminGuestBookingsGuestDto })
  guest: AdminGuestBookingsGuestDto;

  @ApiProperty({ type: AdminGuestSpendAndCreditsDto })
  spendAndCredits: AdminGuestSpendAndCreditsDto;

  @ApiProperty({ type: [AdminGuestBookingRequestItemDto] })
  bookingRequests: AdminGuestBookingRequestItemDto[];

  @ApiProperty({ type: AdminGuestBookingsDataDto })
  data: AdminGuestBookingsDataDto;

  @ApiProperty({ type: AdminGuestBookingsSummaryCountsDto })
  summary: AdminGuestBookingsSummaryCountsDto;
}

/** Demo payload shown in Swagger "Example Value" */
export const ADMIN_GUEST_BOOKINGS_SUMMARY_EXAMPLE: AdminGuestBookingsSummaryResponseDto =
  {
    success: true,
    message: 'Guest bookings retrieved successfully',
    guest: {
      guestId: '2',
      email: 'sudhir.salunke.tech@gmail.com',
      mobile: '+91996656566',
      firstName: 'Sudhir',
      lastName: 'Salunke',
      gender: 'MALE',
      dob: '1990-05-15',
      profilePicUrl: 'https://cdn.example.com/guests/2/profile.jpg',
      status: 'Active',
      isActive: true,
      isRegistered: true,
      isEmailVerified: true,
      isMobileVerified: false,
      address: {
        addressLine1: '123 Main St',
        addressLine2: 'Apt 4',
        city: 'Austin',
        state: 'TX',
        country: 'USA',
        postalCode: '78701',
      },
    },
    spendAndCredits: {
      totalSpend: 1120.0,
      availableCredits: 0,
      currency: 'USD',
    },
    bookingRequests: [
      {
        bookingRequestId: '42',
        bookingId: '123456789',
        bookingCode: 'Q2BR9N',
        bookingRequestSubject: 'Extra Towels',
        bookingRequestMessage:
          'Could you please provide 2 extra towels on arrival?',
        bookingRequestStatus: 'PENDING',
        bookingRequestType: 'SPECIAL',
        bookingRequestRaiseType: 'Guest',
        createdAt: '2024-05-10T10:15:00.000Z',
        updatedAt: '2024-05-10T10:15:00.000Z',
      },
    ],
    data: {
      activeBookings: [
        {
          bookingId: 123456789,
          bookingCode: 'A1B2C3',
          status: 'CONFIRMED',
          checkInDate: '2026-05-20T00:00:00.000Z' as unknown as Date,
          checkOutDate: '2026-05-23T00:00:00.000Z' as unknown as Date,
          checkInTime: '3:00 PM',
          checkOutTime: '11:00 AM',
          currentDate: '2026-05-27T00:00:00.000Z' as unknown as Date,
          daysUntilCheckIn: -7,
          totalGuests: 4,
          nights: 3,
          days: 4,
          isBalancePaid: true,
          financials: {
            subtotal: { 'Sub Total': 1000 },
            pet_fee: { 'Pet Fee': 95 },
            taxAmount: { Taxes: 100 },
            serviceFee: { 'Unit Service Fee': 50 },
            discountAmount: { 'Unit Discount Amount': 0 },
            loyaltyPoints: { 'Unit Loyalty Points': 0 },
            totalAmount: { 'Unit Total Amount': 1245 },
            paidAmount: { 'Unit Paid Amount': 1245 },
            balanceDue: { 'Unit Balance Due': 0 },
            currency: { 'Unit Currency': 'USD' },
          },
          rewardPointsEarned: 124,
          items: [
            {
              title: 'Trackside Bunk House',
              imageUrls: ['https://example.com/images/bunkhouse.jpg'],
              packageNames: ['Weekend Package'],
              bundleProductIds: ['201'],
              guestsCount: 4,
              nights: 3,
              days: 4,
              checkIn: 'Tue May 20 2026',
              checkOut: 'Fri May 23 2026',
              adultsCount: 4,
              childrenCount: 0,
              price: '1000',
              quantity: 1,
            },
          ],
        },
      ],
      upcomingBookings: [
        {
          bookingId: 987654321,
          bookingCode: 'X9Y8Z7',
          status: 'CONFIRMED',
          checkInDate: '2026-06-10T00:00:00.000Z' as unknown as Date,
          checkOutDate: '2026-06-15T00:00:00.000Z' as unknown as Date,
          checkInTime: '3:00 PM',
          checkOutTime: '11:00 AM',
          currentDate: '2026-05-27T00:00:00.000Z' as unknown as Date,
          daysUntilCheckIn: 14,
          totalGuests: 2,
          nights: 5,
          days: 6,
          isBalancePaid: false,
          financials: {
            subtotal: { 'Sub Total': 2000 },
            taxAmount: { Taxes: 200 },
            serviceFee: { 'Unit Service Fee': 100 },
            discountAmount: { 'Unit Discount Amount': 0 },
            loyaltyPoints: { 'Unit Loyalty Points': 0 },
            totalAmount: { 'Unit Total Amount': 2300 },
            paidAmount: { 'Unit Paid Amount': 500 },
            balanceDue: { 'Unit Balance Due': 1800 },
            currency: { 'Unit Currency': 'USD' },
          },
          rewardPointsEarned: 230,
          items: [],
        },
      ],
      pastBookings: [],
    },
    summary: {
      activeCount: 1,
      upcomingCount: 1,
      pastCount: 0,
      totalCount: 2,
      bookingRequestsCount: 1,
    },
  };
