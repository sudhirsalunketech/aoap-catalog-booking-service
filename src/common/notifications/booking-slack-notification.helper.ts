import { PaymentStatusEnum, WinstonLogger } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  formatBookingGuestBreakdownForSlack,
  buildSlackBookingChargeLines,
  resolveBookingGuestCounts,
  resolveBookingPaymentTotals,
  resolveGuestNameFromBookingUnits,
  resolveSlackAccommodationLabels,
} from '../../booking/admin-booking/booking-email-shared';
import { getTaxAmount } from '@aoap/aoap-data-layer';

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
  paymentDetails?: string;
  chargeLines?: Array<{ label: string; amount: number; deduction?: boolean }>;
  lodgingSubtotal?: number;
  taxAmount?: number;
  bookingTotal?: number;
  paidThisPayment?: number;
  totalPaidToDate?: number;
  balanceDue?: number;
  paymentStatus: string;
  bookingId: string;
  bookingCode?: string;
  propertyName: string;
  unitName: string;
  unitsDetail?: string;
  unitCount?: number;
  createdBy?: string;
}

export interface BookingCancellationSlackNotificationPayload {
  name: string;
  email: string;
  cabinName: string;
  unitName: string;
  bookingCode: string;
  checkIn: string;
  checkOut: string;
  cancelledBy: string;
  cancelReason?: string;
}

export type BookingDetailLike = {
  bookingId?: string;
  bookingCode?: string;
  guestId?: string | null;
  cartId?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  status?: string;
  checkInDate?: string | Date | null;
  checkOutDate?: string | Date | null;
  totalGuests?: number;
  remainingBalance?: number;
  totalAmount?: number;
  pricing?: {
    totalAmount?: number;
    subtotal?: number;
    taxAmount?: number;
    serviceFee?: number;
    discountAmount?: number;
    currency?: string;
    pricingBreakdown?: {
      items?: Array<{
        productId?: string;
        productName?: string;
        unitCode?: string;
        unitPrice?: number;
        itemTotal?: number;
        quantity?: number;
      }>;
    };
  };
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
 * Slack after any successful guest payment — deposit (PARTIALLY_CONFIRMED) or full (CONFIRMED).
 */
export function canSendBookingSlackNotification(
  bookingDetail: BookingDetailLike,
): boolean {
  const statusUpper = String(bookingDetail?.status || '').toUpperCase();
  const completedPayments = getCompletedPayments(bookingDetail);

  if (completedPayments.length === 0) {
    return false;
  }

  return ['CONFIRMED', 'PARTIALLY_CONFIRMED', 'CHECKED_IN'].includes(
    statusUpper,
  );
}

export function resolveBookingSlackPaymentStatus(
  bookingDetail: BookingDetailLike,
): string {
  const statusUpper = String(bookingDetail?.status || '').toUpperCase();
  if (statusUpper === 'PARTIALLY_CONFIRMED') {
    return 'PARTIAL PAYMENT COMPLETED';
  }

  const completedPayments = getCompletedPayments(bookingDetail);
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

  if (remainingBalanceRaw > 0.5) {
    return 'PARTIAL PAYMENT COMPLETED';
  }

  return 'COMPLETED';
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

const GUEST_CREATOR_TOKENS = new Set([
  'guest',
  'system',
  'payment-service',
  'payment-webhook',
]);

/** Resolve who created the booking for Slack (guest name or admin/staff name). */
export function resolveCreatedByLabel(
  bookingDetail: BookingDetailLike,
  guestName: string,
): string {
  const resolvedGuest = String(guestName ?? '').trim() || 'Guest';
  const isGuestBooking = Boolean(String(bookingDetail?.cartId ?? '').trim());
  const createdByRaw = String(bookingDetail?.createdBy ?? '').trim();
  const createdByLower = createdByRaw.toLowerCase();
  const guestId = String(bookingDetail?.guestId ?? '').trim();

  if (
    isGuestBooking ||
    GUEST_CREATOR_TOKENS.has(createdByLower) ||
    (guestId && createdByRaw === guestId)
  ) {
    return resolvedGuest;
  }

  const explicitName = String(bookingDetail?.createdByName ?? '').trim();
  if (explicitName && !GUEST_CREATOR_TOKENS.has(explicitName.toLowerCase())) {
    return explicitName;
  }

  if (createdByLower === 'admin') {
    return 'Admin';
  }

  if (createdByRaw) {
    return createdByRaw;
  }

  return 'Admin';
}

/** Resolve who cancelled the booking for Slack (Admin, Guest, or staff id). */
export function resolveCancelledByLabel(
  staffId?: string,
  updatedBy?: string | null,
): string {
  const staff = String(staffId ?? '').trim();
  if (staff) {
    return staff;
  }

  const actor = String(updatedBy ?? 'admin')
    .trim()
    .toLowerCase();
  if (actor === 'guest') {
    return 'Guest';
  }
  if (actor === 'admin') {
    return 'Admin';
  }

  return String(updatedBy ?? 'Admin').trim() || 'Admin';
}

export function buildBookingCancellationSlackNotificationPayload(
  bookingDetail: BookingDetailLike,
  guestEmail: string,
  guestName: string,
  cancelledBy: string,
  cancelReason?: string,
): BookingCancellationSlackNotificationPayload {
  const units = Array.isArray(bookingDetail?.units) ? bookingDetail.units : [];
  const accommodation = resolveSlackAccommodationLabels(units);
  const resolvedGuestName = resolveGuestNameFromBookingDetail(
    bookingDetail,
    guestEmail,
    guestName,
  );

  return {
    name: resolvedGuestName,
    email: guestEmail.trim(),
    cabinName: accommodation.propertyName,
    unitName: accommodation.unitName,
    bookingCode: String(
      bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
    ),
    checkIn: formatSlackDate(bookingDetail?.checkInDate),
    checkOut: formatSlackDate(bookingDetail?.checkOutDate),
    cancelledBy: String(cancelledBy || 'Admin').trim() || 'Admin',
    cancelReason: cancelReason?.trim() || undefined,
  };
}

/**
 * Fire-and-forget POST to notification-service → Slack workflow for cancellations.
 * Failures are logged only; never throws.
 */
export function sendBookingCancellationSlackNotificationInBackground(options: {
  config: ConfigService;
  logger: WinstonLogger;
  context: string;
  bookingDetail: BookingDetailLike;
  guestEmail: string;
  guestName: string;
  cancelledBy: string;
  cancelReason?: string;
  logContext?: Record<string, unknown>;
}): void {
  const {
    config,
    logger,
    context,
    bookingDetail,
    guestEmail,
    guestName,
    cancelledBy,
    cancelReason,
    logContext,
  } = options;

  if (!guestEmail?.includes('@')) {
    logger.warn(
      'Skipping Slack booking cancellation notification — guest email missing',
      context,
      {
        bookingId: bookingDetail?.bookingCode || bookingDetail?.bookingId,
        ...logContext,
      },
    );
    return;
  }

  const notificationServiceUrl =
    config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';
  const payload = buildBookingCancellationSlackNotificationPayload(
    bookingDetail,
    guestEmail,
    guestName,
    cancelledBy,
    cancelReason,
  );

  logger.log(
    'Sending Slack booking cancellation notification in background...',
    context,
    {
      bookingCode: payload.bookingCode,
      cancelledBy: payload.cancelledBy,
      ...logContext,
    },
  );

  axios
    .post(
      `${notificationServiceUrl}/api/notification/slack/booking-cancellation`,
      payload,
      {
        timeout: 10000,
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-key':
            config.get<string>('INTERNAL_SERVICE_API_KEY') ||
            'aoap-dev-internal-key',
        },
      },
    )
    .then((response) => {
      logger.log(
        'Slack booking cancellation notification accepted by notification-service',
        context,
        {
          bookingCode: payload.bookingCode,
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
        'Slack booking cancellation notification failed in background (cancellation unaffected)',
        err.stack || err.message,
        context,
        {
          bookingCode: payload.bookingCode,
          url: `${notificationServiceUrl}/api/notification/slack/booking-cancellation`,
          status: err.response?.status,
          errorMessage:
            err.response?.data?.message || err.message || 'Unknown error',
          errorCode,
          suggestion: isConnectionError
            ? 'Ensure notification-service is running and SLACK_BOOKING_CANCELLATION_WEBHOOK_URL is set'
            : undefined,
          ...logContext,
        },
      );
    });
}

export function buildBookingSlackNotificationPayload(
  bookingDetail: BookingDetailLike,
  guestEmail: string,
  guestName: string,
  options?: { amountPaidThisSession?: number },
): BookingSlackNotificationPayload {
  const paymentTotals = resolveBookingPaymentTotals(
    bookingDetail,
    options?.amountPaidThisSession,
  );
  const paidThisSession =
    options?.amountPaidThisSession != null
      ? Number(options.amountPaidThisSession)
      : paymentTotals.paidThisSession;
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
    paymentAmount: paidThisSession,
    chargeLines: buildSlackBookingChargeLines(bookingDetail),
    lodgingSubtotal: Number(bookingDetail?.pricing?.subtotal || 0),
    taxAmount: getTaxAmount(bookingDetail?.pricing || {}),
    bookingTotal: paymentTotals.bookingTotal,
    paidThisPayment: paidThisSession,
    totalPaidToDate: paymentTotals.totalPaid,
    balanceDue: paymentTotals.balanceDue,
    paymentStatus: resolveBookingSlackPaymentStatus(bookingDetail),
    bookingId: String(
      bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
    ),
    bookingCode: String(
      bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
    ),
    propertyName: accommodation.propertyName,
    unitName: accommodation.unitName,
    unitsDetail: accommodation.unitsDetail,
    unitCount: accommodation.unitCount,
    createdBy: resolveCreatedByLabel(bookingDetail, resolvedGuestName),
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
      'Skipping Slack booking notification — no completed payment or unsupported booking status',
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
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-key':
          config.get<string>('INTERNAL_SERVICE_API_KEY') ||
          'aoap-dev-internal-key',
      },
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
            ? 'Ensure notification-service is running and SLACK_BOOKING_CONFIRMATION_WEBHOOK_URL is set'
            : undefined,
          ...logContext,
        },
      );
    });
}
