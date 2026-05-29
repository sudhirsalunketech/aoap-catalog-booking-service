import { PaymentStatusEnum, WinstonLogger } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  formatBookingGuestBreakdownForSlack,
  resolveBookingGuestCounts,
  resolveGuestNameFromBookingUnits,
  resolveSlackAccommodationLabels,
} from '../../booking/admin-booking/booking-email-shared';

export interface BookingSlackNotificationPayload {
  guestName: string;
  email: string;
  checkIn: string;
  checkOut: string;
  guests?: number;
  guestsBreakdown?: string;
  adults?: number;
  children?: number;
  pets?: number;
  paymentAmount: number;
  paymentStatus: string;
  bookingId: string;
  propertyName: string;
  unitName: string;
  unitsDetail?: string;
  unitCount?: number;
}

export type BookingDetailLike = {
  bookingId?: string;
  bookingCode?: string;
  status?: string;
  checkInDate?: string | Date | null;
  checkOutDate?: string | Date | null;
  totalGuests?: number;
  remainingBalance?: number;
  totalAmount?: number;
  pricing?: { totalAmount?: number };
  payments?: Array<{ status?: string; amount?: number; isActive?: boolean }>;
  units?: Array<{
    product?: { name?: string } | null;
    unit?: { name?: string; unitCode?: string } | null;
    guestsCount?: number;
    quantity?: number;
    attribute?: { adult?: number; child?: number; pet?: number };
    guests?: Array<{
      firstName?: string | null;
      lastName?: string | null;
    }>;
  }>;
  guest?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    profile?: { firstName?: string; lastName?: string };
  } | null;
};

const formatSlackDate = (value: unknown): string => {
  if (!value) return '-';
  const d = new Date(value as string | number | Date);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export function getCompletedPayments(bookingDetail: BookingDetailLike) {
  return Array.isArray(bookingDetail?.payments)
    ? bookingDetail.payments.filter(
        (p) =>
          String(p?.status || '').toUpperCase() ===
            PaymentStatusEnum.COMPLETED && p?.isActive !== false,
      )
    : [];
}

/**
 * Slack is sent only after payment is settled and the booking is confirmed in DB
 * (same rules as Stripe webhook / payment-service flow).
 */
export function canSendBookingSlackNotification(
  bookingDetail: BookingDetailLike,
): boolean {
  const statusUpper = String(bookingDetail?.status || '').toUpperCase();
  const completedPayments = getCompletedPayments(bookingDetail);

  if (completedPayments.length === 0) {
    return false;
  }

  const bookingIsConfirmed = ['CONFIRMED', 'CHECKED_IN'].includes(statusUpper);
  if (!bookingIsConfirmed) {
    return false;
  }

  const totalPaid = completedPayments.reduce(
    (sum, p) => sum + Number(p?.amount || 0),
    0,
  );
  const totalAmount = Number(
    bookingDetail?.pricing?.totalAmount || bookingDetail?.totalAmount || 0,
  );
  const remainingBalanceRaw =
    bookingDetail?.remainingBalance != null
      ? Number(bookingDetail.remainingBalance)
      : Math.max(0, totalAmount - totalPaid);

  const isPaymentPending =
    remainingBalanceRaw > 0.5 ||
    ['PENDING', 'UNPAID', 'PARTIALLY_PAID'].includes(statusUpper);

  return !isPaymentPending;
}

/** Resolve display name from booking detail, guest entity, unit guests, or email. */
export function resolveGuestNameFromBookingDetail(
  bookingDetail: BookingDetailLike,
  guestEmail?: string,
  overrideName?: string,
): string {
  const override = String(overrideName ?? '').trim();
  if (override && override.toLowerCase() !== 'guest') {
    return override;
  }

  const fromUnitGuests = resolveGuestNameFromBookingUnits(
    bookingDetail?.units || [],
  );
  if (fromUnitGuests) return fromUnitGuests;

  const fromGuest = [
    bookingDetail?.guest?.firstName ?? bookingDetail?.guest?.profile?.firstName,
    bookingDetail?.guest?.lastName ?? bookingDetail?.guest?.profile?.lastName,
  ]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean)
    .join(' ');
  if (fromGuest) return fromGuest;

  const unitGuest = bookingDetail?.units?.[0]?.guests?.[0];
  if (unitGuest) {
    const fromUnit = [unitGuest.firstName, unitGuest.lastName]
      .map((s) => String(s ?? '').trim())
      .filter(Boolean)
      .join(' ');
    if (fromUnit) return fromUnit;
  }

  const email = String(guestEmail || bookingDetail?.guest?.email || '').trim();
  if (email.includes('@')) {
    const local = email.split('@')[0]?.trim();
    if (local) {
      return local
        .replace(/[._+-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return 'Guest';
}

export function buildBookingSlackNotificationPayload(
  bookingDetail: BookingDetailLike,
  guestEmail: string,
  guestName: string,
): BookingSlackNotificationPayload {
  const completedPayments = getCompletedPayments(bookingDetail);
  const totalPaid = completedPayments.reduce(
    (sum, p) => sum + Number(p?.amount || 0),
    0,
  );
  const units = Array.isArray(bookingDetail?.units) ? bookingDetail.units : [];
  const accommodation = resolveSlackAccommodationLabels(units);

  const resolvedGuestName = resolveGuestNameFromBookingDetail(
    bookingDetail,
    guestEmail,
    guestName,
  );
  const guestCounts = resolveBookingGuestCounts(units);
  const guestsBreakdown = formatBookingGuestBreakdownForSlack(
    units,
    Number(bookingDetail?.totalGuests) || undefined,
  );

  return {
    guestName: resolvedGuestName,
    email: guestEmail.trim(),
    checkIn: formatSlackDate(bookingDetail?.checkInDate),
    checkOut: formatSlackDate(bookingDetail?.checkOutDate),
    guests:
      guestCounts.adults + guestCounts.children ||
      Number(bookingDetail?.totalGuests) ||
      0,
    guestsBreakdown,
    adults: guestCounts.adults,
    children: guestCounts.children,
    pets: guestCounts.pets,
    paymentAmount: totalPaid,
    paymentStatus: PaymentStatusEnum.COMPLETED,
    bookingId: String(
      bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
    ),
    propertyName: accommodation.propertyName,
    unitName: accommodation.unitName,
    unitsDetail: accommodation.unitsDetail,
    unitCount: accommodation.unitCount,
  };
}

/**
 * Fire-and-forget POST to notification-service → Slack workflow.
 * Failures are logged only; never throws.
 */
export function sendBookingSlackNotificationInBackground(options: {
  config: ConfigService;
  logger: WinstonLogger;
  context: string;
  bookingDetail: BookingDetailLike;
  guestEmail: string;
  guestName: string;
  logContext?: Record<string, unknown>;
}): void {
  const {
    config,
    logger,
    context,
    bookingDetail,
    guestEmail,
    guestName,
    logContext,
  } = options;

  if (!guestEmail?.includes('@')) {
    logger.warn(
      'Skipping Slack booking notification — guest email missing',
      context,
      {
        bookingId: bookingDetail?.bookingCode || bookingDetail?.bookingId,
        ...logContext,
      },
    );
    return;
  }

  if (!canSendBookingSlackNotification(bookingDetail)) {
    logger.log(
      'Skipping Slack booking notification until booking is CONFIRMED with completed payment',
      context,
      {
        bookingId: bookingDetail?.bookingCode || bookingDetail?.bookingId,
        status: bookingDetail?.status,
        ...logContext,
      },
    );
    return;
  }

  const notificationServiceUrl =
    config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';
  const payload = buildBookingSlackNotificationPayload(
    bookingDetail,
    guestEmail,
    guestName,
  );

  logger.log(
    'Sending Slack booking notification in background (admin/offline payment path)...',
    context,
    {
      bookingId: payload.bookingId,
      paymentStatus: payload.paymentStatus,
      ...logContext,
    },
  );

  axios
    .post(`${notificationServiceUrl}/api/notification/slack/booking`, payload, {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    })
    .then((response) => {
      logger.log(
        'Slack booking notification accepted by notification-service',
        context,
        {
          bookingId: payload.bookingId,
          response: response.data,
          ...logContext,
        },
      );
    })
    .catch((error: unknown) => {
      const err = error as {
        code?: string;
        message?: string;
        stack?: string;
        response?: { status?: number; data?: { message?: string } };
      };
      const errorCode = err.code || err.response?.status;
      const isConnectionError =
        errorCode === 'ECONNREFUSED' ||
        errorCode === 'ETIMEDOUT' ||
        errorCode === 'ENOTFOUND' ||
        errorCode === 'ECONNABORTED';

      logger.error(
        'Slack booking notification failed in background (booking unaffected)',
        err.stack || err.message,
        context,
        {
          bookingId: payload.bookingId,
          url: `${notificationServiceUrl}/api/notification/slack/booking`,
          status: err.response?.status,
          errorMessage:
            err.response?.data?.message || err.message || 'Unknown error',
          errorCode,
          suggestion: isConnectionError
            ? 'Ensure notification-service is running and SLACK_WEBHOOK_URL is set'
            : undefined,
          ...logContext,
        },
      );
    });
}
