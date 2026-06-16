/**
 * Shared HTML sections for booking-related emails (confirmation, special request, etc.).
 */
import {
  getLineItemsForPetFeeLabel,
  buildPetFeeLineLabelFromTotal,
  formatPolicyTime12Hour,
  formatUnitCodeForDisplay,
  getPetFeeAmount,
  getTaxAmount,
  resolveNightWisePricingLine,
} from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';

export type UnitGuestCounts = {
  adults: number;
  children: number;
  pets: number;
};

/** 12-hour policy clock for emails (e.g. `03:00 PM`), with fallback label. */
export function formatPolicyTimeForBookingEmail(
  raw: unknown,
  fallback: string,
): string {
  return formatPolicyTime12Hour(raw) ?? fallback;
}

/** Per-unit guest counts from `attribute`; legacy fallback treats `guestsCount` as adults. */
export function resolveUnitGuestCounts(unit: any): UnitGuestCounts {
  const attr = unit?.attribute ?? {};
  let adults = Math.max(0, Number(attr.adult ?? 0));
  let children = Math.max(0, Number(attr.child ?? 0));
  const pets = Math.max(0, Number(attr.pet ?? 0));
  if (adults + children === 0) {
    adults = Math.max(0, Number(unit?.guestsCount ?? 0));
  }
  return { adults, children, pets };
}

export function formatUnitGuestBreakdownForEmail(
  unit: any,
  separator: ' · ' | ', ' = ' · ',
): string {
  const { adults, children, pets } = resolveUnitGuestCounts(unit);
  const parts = [
    `${adults} Adult${adults === 1 ? '' : 's'}`,
    `${children} Child${children === 1 ? '' : 'ren'}`,
    `${pets} Pet${pets === 1 ? '' : 's'}`,
  ];
  return parts.join(separator);
}

export function sumGuestHeadcountForUnits(units: any[]): number {
  return units.reduce((sum, u) => {
    const { adults, children } = resolveUnitGuestCounts(u);
    const qty = Math.max(1, Number(u?.quantity || 1));
    return sum + (adults + children) * qty;
  }, 0);
}

/** Sum adult / child / pet counts across all booking units (respects quantity). */
export function resolveBookingGuestCounts(units: any[]): UnitGuestCounts {
  if (!Array.isArray(units) || units.length === 0) {
    return { adults: 0, children: 0, pets: 0 };
  }
  return units.reduce(
    (acc, u) => {
      const qty = Math.max(1, Number(u?.quantity || 1));
      const c = resolveUnitGuestCounts(u);
      return {
        adults: acc.adults + c.adults * qty,
        children: acc.children + c.children * qty,
        pets: acc.pets + c.pets * qty,
      };
    },
    { adults: 0, children: 0, pets: 0 },
  );
}

/** Slack / messaging: "2 Adults · 1 Child · 1 Pet" (booking total) */
export function formatBookingGuestBreakdownForSlack(
  units: any[],
  fallbackTotalGuests?: number,
): string {
  const sorted = sortBookingUnitsForEmail(units || []);
  if (sorted.length > 1) {
    return formatPerUnitGuestBreakdownForSlack(sorted);
  }
  const { adults, children, pets } = resolveBookingGuestCounts(units);
  if (adults + children + pets === 0 && fallbackTotalGuests) {
    const n = Math.max(0, Number(fallbackTotalGuests) || 0);
    return `${n} Adult${n === 1 ? '' : 's'}`;
  }
  return formatUnitGuestBreakdownCompact(sorted[0] || {});
}

/** Per-unit: "D1 (2 Adults · 2 Children · 2 Pets), D2 (...)" */
export function formatUnitGuestBreakdownCompact(unit: any): string {
  const { adults, children, pets } = resolveUnitGuestCounts(unit);
  return [
    `${adults} Adult${adults === 1 ? '' : 's'}`,
    `${children} Child${children === 1 ? '' : 'ren'}`,
    `${pets} Pet${pets === 1 ? '' : 's'}`,
  ].join(' · ');
}

export function formatPerUnitGuestBreakdownForSlack(units: any[]): string {
  const sorted = sortBookingUnitsForEmail(units || []);
  if (!sorted.length) {
    return '0 Adults · 0 Children · 0 Pets';
  }
  return sorted
    .map((u) => {
      const label = shortUnitLabelForEmail(u);
      return `${label} (${formatUnitGuestBreakdownCompact(u)})`;
    })
    .join(', ');
}

/** Short unit codes joined: "D5 . D11D12 . F8" or "D1" */
export function formatUnitLabelsForSlack(units: any[]): string {
  const sorted = sortBookingUnitsForEmail(units || []);
  const labels = sorted
    .map((u) => shortUnitLabelForEmail(u))
    .filter((l) => l && l !== 'Unit');
  if (!labels.length) return '-';
  if (labels.length === 1) return labels[0];
  return labels.join(' . ');
}

export type SlackAccommodationLabels = {
  /** Unique cabin / product names, e.g. "Odyssey Resort · Lakeside Cabin" */
  propertyName: string;
  /** Unit labels, e.g. "D1 · D2" or "Odyssey (D1) · Lakeside (D3)" */
  unitName: string;
  /** Per-unit line for multi-cabin bookings */
  unitsDetail: string;
  unitCount: number;
};

/**
 * Multi-unit Slack labels:
 * - cabinName: all product names joined
 * - unitName: short codes only, e.g. "D5 . D11D12 . F8"
 */
export function resolveSlackAccommodationLabels(
  units: any[],
): SlackAccommodationLabels {
  const list = Array.isArray(units) ? units : [];
  if (list.length === 0) {
    return {
      propertyName: 'Your stay',
      unitName: '-',
      unitsDetail: '-',
      unitCount: 0,
    };
  }

  const sorted = sortBookingUnitsForEmail(list);
  const cabinNames = [
    ...new Set(
      sorted.map((u) => String(u?.product?.name || '').trim()).filter(Boolean),
    ),
  ];

  const propertyName =
    cabinNames.length > 0 ? cabinNames.join(' · ') : 'Your stay';
  const unitName = formatUnitLabelsForSlack(sorted);
  const unitsDetail = sorted
    .map((u) => {
      const cabin = String(u?.product?.name || '').trim();
      const label = shortUnitLabelForEmail(u);
      return cabin ? `${cabin} (${label})` : label;
    })
    .join(' · ');

  return {
    propertyName,
    unitName,
    unitsDetail,
    unitCount: sorted.length,
  };
}

export function formatSlackCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: String(currency || 'USD').toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export type BookingPaymentTotals = {
  bookingTotal: number;
  totalPaid: number;
  balanceDue: number;
  paidThisSession: number;
};

export type BookingPaymentRecord = {
  status?: string;
  amount?: number;
  isActive?: boolean;
  paidAt?: string | Date;
  createdAt?: string | Date;
  paymentMethod?: string;
};

export function getCompletedBookingPayments(bookingDetail: {
  payments?: BookingPaymentRecord[];
}) {
  return Array.isArray(bookingDetail?.payments)
    ? bookingDetail.payments.filter(
        (p) =>
          String(p?.status || '').toUpperCase() === 'COMPLETED' &&
          p?.isActive !== false,
      )
    : [];
}

function resolveLatestCompletedPaymentDate(
  bookingDetail: { payments?: BookingPaymentRecord[] },
  options?: { fallbackToNow?: boolean },
): Date | null {
  const completed = getCompletedBookingPayments(bookingDetail);
  let latest: Date | null = null;
  for (const p of completed) {
    const raw = p.paidAt ?? p.createdAt;
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    if (!latest || d.getTime() > latest.getTime()) latest = d;
  }
  if (!latest && options?.fallbackToNow) return new Date();
  return latest;
}

export function formatPartialPaymentRecordDate(
  bookingDetail: { payments?: BookingPaymentRecord[] },
  options?: { fallbackToNow?: boolean },
): string | null {
  const d = resolveLatestCompletedPaymentDate(bookingDetail, options);
  if (!d) return null;
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/Chicago',
  });
}

export function resolveBookingPaymentTotals(
  bookingDetail: any,
  amountPaidThisSession?: number,
): BookingPaymentTotals {
  const pricing = bookingDetail?.pricing || {};
  const bookingTotal = Number(
    pricing.totalAmount || bookingDetail?.totalAmount || 0,
  );
  const completed = getCompletedBookingPayments(bookingDetail);
  const totalPaid = completed.reduce(
    (sum, p) => sum + Number(p?.amount || 0),
    0,
  );
  const balanceDue =
    bookingDetail?.remainingBalance != null
      ? Math.max(0, Number(bookingDetail.remainingBalance))
      : Math.max(0, bookingTotal - totalPaid);
  const paidThisSession =
    amountPaidThisSession != null &&
    Number.isFinite(Number(amountPaidThisSession))
      ? Number(amountPaidThisSession)
      : completed.length > 0
        ? Number(completed[completed.length - 1]?.amount || 0)
        : 0;

  return { bookingTotal, totalPaid, balanceDue, paidThisSession };
}

export function isBookingPartiallyPaid(
  bookingDetail: any,
  amountPaidThisSession?: number,
): boolean {
  const totals = resolveBookingPaymentTotals(
    bookingDetail,
    amountPaidThisSession,
  );
  return totals.totalPaid > 0.5 && totals.balanceDue > 0.5;
}

/** Guest completed final payment after an earlier deposit/partial payment. */
export function isBookingFullyPaidAfterPartial(
  totals: BookingPaymentTotals,
  bookingDetail?: { payments?: BookingPaymentRecord[] },
): boolean {
  if (totals.balanceDue > 0.5) return false;
  const priorPaid = Math.max(
    0,
    Math.round((totals.totalPaid - totals.paidThisSession) * 100) / 100,
  );
  if (priorPaid > 0.5) return true;
  return getCompletedBookingPayments(bookingDetail || {}).length > 1;
}

export function isBookingUnpaidPending(
  bookingDetail: any,
  amountPaidThisSession?: number,
): boolean {
  const totals = resolveBookingPaymentTotals(
    bookingDetail,
    amountPaidThisSession,
  );
  return totals.totalPaid <= 0.5 && totals.balanceDue > 0.5;
}

/** Payment totals card for guest booking confirmation emails. */
export function buildBookingEmailPaymentTotalsHtml(options: {
  isPartialPayment: boolean;
  totals: BookingPaymentTotals;
  bookingTotal: number;
  formatMoney: (value: number) => string;
  partialPaymentDate?: string | null;
  bookingDetail?: { payments?: BookingPaymentRecord[] };
  styles: {
    border: string;
    textDark: string;
    orange: string;
    green?: string;
    textMuted?: string;
    supportBg?: string;
  };
}): string {
  const {
    isPartialPayment,
    totals,
    bookingTotal,
    formatMoney,
    partialPaymentDate,
    bookingDetail,
    styles,
  } = options;
  const { border, textDark, orange } = styles;
  const green = styles.green || '#10B981';
  const paidInFullBg = '#ecfdf5';
  const textMuted = styles.textMuted || '#6b7280';
  const supportBg = styles.supportBg || '#fff7ed';

  const esc = (v: string) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const amountRow = (
    label: string,
    hint: string | undefined,
    amount: string,
    emphasize = false,
    dividerTop = false,
  ) => {
    const topBorder = dividerTop
      ? `border-top:1px solid ${border}; padding-top:10px;`
      : '';
    return `<tr>
      <td style="padding:8px 0; ${topBorder} vertical-align:top;">
        <span style="font-size:13px; font-weight:${emphasize ? '700' : '600'}; color:${textDark};">${esc(label)}</span>
        ${hint ? `<br/><span style="font-size:11px; color:${textMuted}; line-height:1.4;">${esc(hint)}</span>` : ''}
      </td>
      <td style="padding:8px 0; ${topBorder} text-align:right; vertical-align:top; font-size:13px; font-weight:${emphasize ? '700' : '600'}; color:${textDark}; white-space:nowrap;">${amount}</td>
    </tr>`;
  };

  if (!isPartialPayment) {
    const paidAfterPartial = isBookingFullyPaidAfterPartial(
      totals,
      bookingDetail,
    );

    if (!paidAfterPartial) {
      return `<div style="border:1px solid ${border}; border-radius:8px; padding:14px 16px; margin-bottom:18px; background:#fff;">
      <p style="margin:0 0 4px 0; font-size:9px; letter-spacing:0.14em; color:${textMuted}; text-transform:uppercase;">Payment details</p>
      <p style="margin:0 0 12px 0; font-size:12px; color:${textMuted}; line-height:1.45;">Paid in full — no balance remaining.</p>
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        ${amountRow('Total charged', 'Full amount for your booking', formatMoney(bookingTotal), true)}
      </table>
    </div>`;
    }

    const priorPaid = Math.max(
      0,
      Math.round((totals.totalPaid - totals.paidThisSession) * 100) / 100,
    );
    const finalPaymentHint = partialPaymentDate
      ? `Final payment received on ${partialPaymentDate}`
      : 'Final payment toward your booking';
    const completed = getCompletedBookingPayments(bookingDetail || {}).sort(
      (a, b) => {
        const ta = new Date(a.paidAt ?? a.createdAt ?? 0).getTime();
        const tb = new Date(b.paidAt ?? b.createdAt ?? 0).getTime();
        return ta - tb;
      },
    );
    const historyRows = completed
      .map((p, idx) => {
        const pay = p as {
          paidAt?: string | Date;
          createdAt?: string | Date;
          paymentMethod?: string;
        };
        const raw = pay.paidAt ?? pay.createdAt;
        const dateLabel = raw
          ? new Date(raw).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              timeZone: 'America/Chicago',
            })
          : 'Date not recorded';
        const method = String(
          (p as { paymentMethod?: string }).paymentMethod || '',
        ).trim();
        return amountRow(
          dateLabel,
          method ? `Payment ${idx + 1} · ${method}` : `Payment ${idx + 1}`,
          formatMoney(Number(p.amount || 0)),
        );
      })
      .join('');
    const historyHtml =
      historyRows.length > 0
        ? `<p style="margin:14px 0 6px 0; font-size:9px; letter-spacing:0.12em; color:${textMuted}; text-transform:uppercase;">Payment history</p>
         <table role="presentation" style="width:100%; border-collapse:collapse;">${historyRows}</table>`
        : '';

    return `<div style="border:1px solid ${border}; border-radius:8px; padding:14px 16px; margin-bottom:18px; background:#fff;">
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:10px;">
      <tr>
        <td style="vertical-align:top;">
          <p style="margin:0 0 4px 0; font-size:9px; letter-spacing:0.14em; color:${textMuted}; text-transform:uppercase;">Payment details</p>
          <p style="margin:0; font-size:12px; color:${textMuted}; line-height:1.45;">Paid in full — no balance remaining. Your booking is fully confirmed.</p>
        </td>
        <td style="text-align:right; vertical-align:top; white-space:nowrap;">
          <span style="display:inline-block; background:${paidInFullBg}; color:${green}; font-size:10px; font-weight:700; letter-spacing:0.06em; padding:5px 10px; border-radius:999px; text-transform:uppercase;">Paid in full</span>
        </td>
      </tr>
    </table>
    <table role="presentation" style="width:100%; border-collapse:collapse; margin:12px 0 4px 0;">
      <tr><td style="padding:0 0 6px 0; font-size:11px; color:${textMuted};">100% paid · booking fully confirmed</td></tr>
      <tr><td style="padding:0;"><div style="background:#e5e7eb; border-radius:999px; height:8px; overflow:hidden;"><div style="background:${green}; width:100%; height:8px; border-radius:999px;"></div></div></td></tr>
    </table>
    <table role="presentation" style="width:100%; border-collapse:collapse;">
      ${amountRow('Full booking total', 'Total cost for your stay (fees & taxes included)', formatMoney(totals.bookingTotal))}
      ${priorPaid > 0.5 ? amountRow('Earlier payments', 'Previously applied to this booking', formatMoney(priorPaid)) : ''}
      ${amountRow('Final payment received', finalPaymentHint, formatMoney(totals.paidThisSession))}
      ${amountRow('Total paid', '100% of booking total', formatMoney(totals.totalPaid), false, true)}
    </table>
    ${historyHtml}
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-top:12px; border-top:2px solid ${border};">
      <tr>
        <td style="padding:14px 0 0 0; vertical-align:top;">
          <span style="font-size:16px; font-weight:700; color:${green}; letter-spacing:-0.02em;">Total charged</span><br/>
          <span style="font-size:11px; color:${textMuted}; line-height:1.4;">Full amount for your booking</span>
        </td>
        <td style="padding:14px 0 0 0; text-align:right; vertical-align:top; font-size:22px; font-weight:700; color:${green}; letter-spacing:-0.02em; white-space:nowrap;">${formatMoney(bookingTotal)}</td>
      </tr>
    </table>
  </div>`;
  }

  const priorPaid = Math.max(
    0,
    Math.round((totals.totalPaid - totals.paidThisSession) * 100) / 100,
  );
  const percentPaid =
    totals.bookingTotal > 0
      ? Math.min(
          100,
          Math.round((totals.totalPaid / totals.bookingTotal) * 100),
        )
      : 0;
  const latestPaymentHint = partialPaymentDate
    ? `Received on ${partialPaymentDate}`
    : 'Most recent payment toward your booking';

  const completed = getCompletedBookingPayments(bookingDetail || {}).sort(
    (a, b) => {
      const ta = new Date(a.paidAt ?? a.createdAt ?? 0).getTime();
      const tb = new Date(b.paidAt ?? b.createdAt ?? 0).getTime();
      return ta - tb;
    },
  );
  const historyRows = completed
    .map((p, idx) => {
      const pay = p as {
        paidAt?: string | Date;
        createdAt?: string | Date;
        paymentMethod?: string;
      };
      const raw = pay.paidAt ?? pay.createdAt;
      const dateLabel = raw
        ? new Date(raw).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'America/Chicago',
          })
        : 'Date not recorded';
      const method = String(
        (p as { paymentMethod?: string }).paymentMethod || '',
      ).trim();
      return amountRow(
        dateLabel,
        method ? `Payment ${idx + 1} · ${method}` : `Payment ${idx + 1}`,
        formatMoney(Number(p.amount || 0)),
      );
    })
    .join('');
  const historyHtml =
    historyRows.length > 0
      ? `<p style="margin:14px 0 6px 0; font-size:9px; letter-spacing:0.12em; color:${textMuted}; text-transform:uppercase;">Payment history</p>
         <table role="presentation" style="width:100%; border-collapse:collapse;">${historyRows}</table>`
      : '';

  return `<div style="border:1px solid ${border}; border-radius:8px; padding:14px 16px; margin-bottom:18px; background:#fff;">
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:10px;">
      <tr>
        <td style="vertical-align:top;">
          <p style="margin:0 0 4px 0; font-size:9px; letter-spacing:0.14em; color:${textMuted}; text-transform:uppercase;">Payment details</p>
          <p style="margin:0; font-size:12px; color:${textMuted}; line-height:1.45;">Partial payment received — complete the remaining balance to fully confirm your booking.</p>
        </td>
        <td style="text-align:right; vertical-align:top; white-space:nowrap;">
          <span style="display:inline-block; background:${supportBg}; color:${orange}; font-size:10px; font-weight:700; letter-spacing:0.06em; padding:5px 10px; border-radius:999px; text-transform:uppercase;">Balance pending</span>
        </td>
      </tr>
    </table>
    <table role="presentation" style="width:100%; border-collapse:collapse; margin:12px 0 4px 0;">
      <tr><td style="padding:0 0 6px 0; font-size:11px; color:${textMuted};">${percentPaid}% paid · ${formatMoney(totals.balanceDue)} still due</td></tr>
      <tr><td style="padding:0;"><div style="background:#e5e7eb; border-radius:999px; height:8px; overflow:hidden;"><div style="background:${orange}; width:${percentPaid}%; max-width:100%; height:8px; border-radius:999px;"></div></div></td></tr>
    </table>
    <table role="presentation" style="width:100%; border-collapse:collapse;">
      ${amountRow('Full booking total', 'Total cost for your stay (fees & taxes included)', formatMoney(totals.bookingTotal))}
      ${priorPaid > 0.5 ? amountRow('Earlier payments', 'Previously applied to this booking', formatMoney(priorPaid)) : ''}
      ${amountRow('Latest payment received', latestPaymentHint, formatMoney(totals.paidThisSession))}
      ${amountRow('Total paid so far', `${percentPaid}% of booking total`, formatMoney(totals.totalPaid), false, true)}
    </table>
    ${historyHtml}
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-top:12px; border-top:2px solid ${border};">
      <tr>
        <td style="padding:14px 0 0 0; vertical-align:top;">
          <span style="font-size:16px; font-weight:700; color:${orange}; letter-spacing:-0.02em;">Remaining balance due</span><br/>
          <span style="font-size:11px; color:${textMuted}; line-height:1.4;">Amount required to fully confirm your booking</span>
        </td>
        <td style="padding:14px 0 0 0; text-align:right; vertical-align:top; font-size:22px; font-weight:700; color:${orange}; letter-spacing:-0.02em; white-space:nowrap;">${formatMoney(totals.balanceDue)}</td>
      </tr>
    </table>
  </div>`;
}

export function buildBookingEmailPartialPaymentNoticeHtml(options: {
  formatMoney: (value: number) => string;
  balanceDue: number;
  styles: {
    orange: string;
    textDark: string;
    supportBg: string;
  };
}): string {
  const { formatMoney, balanceDue, styles } = options;
  return `<div style="background:${styles.supportBg}; border-left:4px solid ${styles.orange}; border-radius:0 8px 8px 0; padding:14px 16px; margin:0 0 18px 0;">
    <p style="margin:0; font-size:13px; color:${styles.textDark}; line-height:1.55;">
      <strong style="font-weight:700;">Partial payment received.</strong>
      Your remaining balance is <strong>${formatMoney(balanceDue)}</strong>.
      Click <strong>Complete payment</strong> below to pay the rest of your booking.
    </p>
  </div>`;
}

/** Admin notification: partial / balance payment breakdown (email-safe HTML). */
export function buildAdminBookingPaymentDetailsHtml(
  bookingDetail: any,
  currency = 'USD',
): string {
  const esc = (v: string) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const fmt = (n: number) =>
    `${String(currency).toUpperCase()} ${Number(n || 0).toLocaleString(
      'en-US',
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
    )}`;

  const totals = resolveBookingPaymentTotals(bookingDetail);
  const isPartial = isBookingPartiallyPaid(bookingDetail);
  if (!isPartial && totals.totalPaid <= 0.5) {
    return '';
  }

  const partialDate = formatPartialPaymentRecordDate(bookingDetail, {
    fallbackToNow: false,
  });
  const percentPaid =
    totals.bookingTotal > 0
      ? Math.min(
          100,
          Math.round((totals.totalPaid / totals.bookingTotal) * 100),
        )
      : 0;
  const priorPaid = Math.max(
    0,
    Math.round((totals.totalPaid - totals.paidThisSession) * 100) / 100,
  );

  const completed = getCompletedBookingPayments(bookingDetail).sort((a, b) => {
    const ta = new Date(a.paidAt ?? a.createdAt ?? 0).getTime();
    const tb = new Date(b.paidAt ?? b.createdAt ?? 0).getTime();
    return ta - tb;
  });
  const historyRows = completed
    .map((p, idx) => {
      const raw = p.paidAt ?? p.createdAt;
      const dateLabel = raw
        ? new Date(raw).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'America/Chicago',
          })
        : '—';
      const method = String(p.paymentMethod || '').trim();
      return `<tr>
        <td style="padding:8px 0; font-size:12px; color:#6b7280; border-top:1px solid #E5E7EB;">${esc(`Payment ${idx + 1} · ${dateLabel}${method ? ` · ${method}` : ''}`)}</td>
        <td style="padding:8px 0; font-size:12px; color:#1f2937; text-align:right; border-top:1px solid #E5E7EB; font-weight:600;">${esc(fmt(Number(p.amount || 0)))}</td>
      </tr>`;
    })
    .join('');

  const priorRow =
    priorPaid > 0.5
      ? `<tr>
        <td style="padding:6px 0; font-size:12px; color:#6b7280;">Earlier payments</td>
        <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; font-weight:600;">${esc(fmt(priorPaid))}</td>
      </tr>`
      : '';

  const headline = isPartial ? 'Partial payment received' : 'Payment summary';
  const intro = isPartial
    ? `Guest paid <strong>${esc(fmt(totals.paidThisSession))}</strong>${partialDate ? ` on ${esc(partialDate)}` : ''}. <strong>${esc(fmt(totals.balanceDue))}</strong> is still due to fully confirm this booking.`
    : `Total collected: <strong>${esc(fmt(totals.totalPaid))}</strong>.`;

  return `<div style="border:1px solid #FCD34D; border-radius:8px; padding:14px 16px; margin:0 0 14px 0; background:#FFFBEB;">
    <p style="margin:0 0 4px 0; font-size:9px; letter-spacing:0.14em; color:#92400e; text-transform:uppercase;">Payment details</p>
    <p style="margin:0 0 10px 0; font-size:14px; font-weight:700; color:#92400e;">${esc(headline)}</p>
    <p style="margin:0 0 12px 0; font-size:12px; color:#78350f; line-height:1.5;">${intro}</p>
    <p style="margin:0 0 6px 0; font-size:11px; color:#92400e;">${percentPaid}% paid · ${esc(fmt(totals.balanceDue))} remaining</p>
    <div style="background:#e5e7eb; border-radius:999px; height:8px; overflow:hidden; margin-bottom:12px;">
      <div style="background:#F59E0B; width:${percentPaid}%; max-width:100%; height:8px; border-radius:999px;"></div>
    </div>
    <table role="presentation" style="width:100%; border-collapse:collapse;">
      <tr>
        <td style="padding:6px 0; font-size:12px; color:#6b7280;">Full booking total</td>
        <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; font-weight:600;">${esc(fmt(totals.bookingTotal))}</td>
      </tr>
      ${priorRow}
      <tr>
        <td style="padding:6px 0; font-size:12px; color:#6b7280;">Latest payment received</td>
        <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; font-weight:600;">${esc(fmt(totals.paidThisSession))}</td>
      </tr>
      <tr>
        <td style="padding:6px 0; font-size:12px; color:#6b7280;">Total paid to date</td>
        <td style="padding:6px 0; font-size:12px; color:#1f2937; text-align:right; font-weight:600;">${esc(fmt(totals.totalPaid))}</td>
      </tr>
      <tr>
        <td style="padding:8px 0; font-size:13px; color:#92400e; font-weight:700; border-top:1px solid #FCD34D;">Remaining balance due</td>
        <td style="padding:8px 0; font-size:15px; color:#D97706; text-align:right; font-weight:700; border-top:1px solid #FCD34D;">${esc(fmt(totals.balanceDue))}</td>
      </tr>
      ${historyRows}
    </table>
  </div>`;
}

export type SlackBookingChargeLine = {
  label: string;
  amount: number;
  deduction?: boolean;
};

/** Structured charge lines for Slack Charges section. */
export function buildSlackBookingChargeLines(
  bookingDetail: any,
): SlackBookingChargeLine[] {
  const pricing = bookingDetail?.pricing || {};
  const lines: SlackBookingChargeLine[] = [];
  const units = resolveUnitsForBookingEmail(bookingDetail);
  const sorted = sortBookingUnitsForEmail(units);
  const pbItems = Array.isArray(pricing?.pricingBreakdown?.items)
    ? pricing.pricingBreakdown.items
    : [];
  const roomCharge = Number(pricing.subtotal || 0);

  if (pbItems.length > 0) {
    pbItems.forEach((it: any, idx: number) => {
      const unit = sorted.length === pbItems.length ? sorted[idx] : sorted[idx];
      const unitLabel = unit
        ? shortUnitLabelForEmail(unit)
        : it.unitCode
          ? formatUnitCodeForDisplay(String(it.unitCode))
          : `Unit ${idx + 1}`;
      const nightLine = resolveNightWisePricingLine({
        productName: it.productName,
        unitCode: it.unitCode,
        itemTotal: it.itemTotal,
        unitPrice: it.unitPrice,
        pricePerNight: it.pricePerNight,
        stayNights: it.stayNights,
        quantity: it.quantity,
        startDate: unit?.startDate ?? it.startDate,
        endDate: unit?.endDate ?? it.endDate,
        rateSnapshot: it.rateSnapshot ?? unit?.rateSnapshot,
      });
      const nightsLabel =
        nightLine.stayNights === 1
          ? '1 night'
          : `${nightLine.stayNights} nights`;
      lines.push({
        label: `${unitLabel} (${nightsLabel})`,
        amount: nightLine.lineTotal,
      });
    });
  } else if (sorted.length > 0) {
    for (const u of sorted) {
      const unitLabel = shortUnitLabelForEmail(u);
      const lineTotal = resolveUnitLinePrice(u, bookingDetail, roomCharge);
      const nightLine = resolveNightWisePricingLine({
        productName: u?.product?.name,
        itemTotal: lineTotal,
        stayNights: u?.stayNights ?? u?.rateSnapshot?.stayNight,
        quantity: u?.quantity,
        startDate: u?.startDate ?? bookingDetail?.checkInDate,
        endDate: u?.endDate ?? bookingDetail?.checkOutDate,
        rateSnapshot: u?.rateSnapshot,
      });
      const nightsLabel =
        nightLine.stayNights === 1
          ? '1 night'
          : `${nightLine.stayNights} nights`;
      lines.push({ label: `${unitLabel} (${nightsLabel})`, amount: lineTotal });
    }
  } else if (roomCharge > 0) {
    lines.push({ label: 'Lodging', amount: roomCharge });
  }

  const petFee = getPetFeeAmount(pricing);
  if (petFee > 0) lines.push({ label: 'Pet Fee', amount: petFee });

  const discount = Number(pricing.discountAmount || 0);
  if (discount > 0) {
    lines.push({ label: 'Member Discount', amount: discount, deduction: true });
  }

  const cleaning = Number(pricing.serviceFee || 0);
  if (cleaning > 0) lines.push({ label: 'Cleaning Fee', amount: cleaning });

  const reschedule = Number(
    (pricing as { rescheduleFee?: number; reschedule_fee?: number })
      .rescheduleFee ??
      (pricing as { reschedule_fee?: number }).reschedule_fee ??
      0,
  );
  if (reschedule > 0) {
    lines.push({ label: 'Reschedule Fee', amount: reschedule });
  }

  const tax = getTaxAmount(pricing);
  if (tax > 0) lines.push({ label: 'Tax', amount: tax });

  return lines;
}

/** Aligned row inside Slack ``` code blocks (monospace preserves columns). */
function slackTableRow(label: string, amount: string, labelWidth = 24): string {
  const safe =
    label.length > labelWidth
      ? `${label.slice(0, Math.max(0, labelWidth - 1))}…`
      : label;
  return `${safe.padEnd(labelWidth, ' ')}  ${amount}`;
}

function wrapSlackCodeBlock(lines: string[]): string {
  if (!lines.length) return '';
  return ['```', ...lines, '```'].join('\n');
}

/**
 * Slack payment breakdown — lodging (night-wise), fees, and payment summary
 * with aligned table inside a code block (Slack-safe formatting).
 */
export function formatBookingPaymentDetailsForSlack(
  bookingDetail: any,
  options?: { amountPaidThisSession?: number },
): string {
  const pricing = bookingDetail?.pricing || {};
  const currency = String(pricing.currency || bookingDetail?.currency || 'USD');
  const fmt = (n: number) => formatSlackCurrency(n, currency);
  const lodgingLines: string[] = [];

  const units = resolveUnitsForBookingEmail(bookingDetail);
  const sorted = sortBookingUnitsForEmail(units);
  const pbItems = Array.isArray(pricing?.pricingBreakdown?.items)
    ? pricing.pricingBreakdown.items
    : [];
  const roomCharge = Number(pricing.subtotal || 0);

  if (pbItems.length > 0) {
    pbItems.forEach((it: any, idx: number) => {
      const unit = sorted.length === pbItems.length ? sorted[idx] : sorted[idx];
      const unitLabel = unit
        ? shortUnitLabelForEmail(unit)
        : it.unitCode
          ? formatUnitCodeForDisplay(String(it.unitCode))
          : `Unit ${idx + 1}`;
      const cabin = String(
        it.productName || unit?.product?.name || 'Accommodation',
      ).trim();
      const nightLine = resolveNightWisePricingLine({
        productName: cabin,
        unitCode: it.unitCode,
        itemTotal: it.itemTotal,
        unitPrice: it.unitPrice,
        pricePerNight: it.pricePerNight,
        stayNights: it.stayNights,
        quantity: it.quantity,
        startDate: unit?.startDate ?? it.startDate,
        endDate: unit?.endDate ?? it.endDate,
        rateSnapshot: it.rateSnapshot ?? unit?.rateSnapshot,
      });
      lodgingLines.push(
        `  ${unitLabel} (${cabin})`,
        `  ${fmt(nightLine.pricePerNight)}/night × ${nightLine.stayNights} night${nightLine.stayNights === 1 ? '' : 's'} = ${fmt(nightLine.lineTotal)}`,
      );
    });
  } else if (sorted.length > 0) {
    for (const u of sorted) {
      const unitLabel = shortUnitLabelForEmail(u);
      const cabin = String(u?.product?.name || 'Accommodation').trim();
      const lineTotal = resolveUnitLinePrice(u, bookingDetail, roomCharge);
      const nightLine = resolveNightWisePricingLine({
        productName: cabin,
        itemTotal: lineTotal,
        stayNights: u?.stayNights ?? u?.rateSnapshot?.stayNight,
        quantity: u?.quantity,
        startDate: u?.startDate ?? bookingDetail?.checkInDate,
        endDate: u?.endDate ?? bookingDetail?.checkOutDate,
        rateSnapshot: u?.rateSnapshot,
      });
      lodgingLines.push(
        `  ${unitLabel} (${cabin})`,
        `  ${fmt(nightLine.pricePerNight)}/night × ${nightLine.stayNights} night${nightLine.stayNights === 1 ? '' : 's'} = ${fmt(nightLine.lineTotal)}`,
      );
    }
  } else if (roomCharge > 0) {
    lodgingLines.push(`  Room Charge: ${fmt(roomCharge)}`);
  }

  const feeRows: string[] = [];
  const petFee = getPetFeeAmount(pricing);
  if (petFee > 0) feeRows.push(slackTableRow('Pet Fee', fmt(petFee)));

  const discount = Number(pricing.discountAmount || 0);
  if (discount > 0) {
    feeRows.push(slackTableRow('Member Discount', `-${fmt(discount)}`));
  }

  const cleaning = Number(pricing.serviceFee || 0);
  if (cleaning > 0) feeRows.push(slackTableRow('Cleaning Fee', fmt(cleaning)));

  const reschedule = Number(
    (pricing as { rescheduleFee?: number; reschedule_fee?: number })
      .rescheduleFee ??
      (pricing as { reschedule_fee?: number }).reschedule_fee ??
      0,
  );
  if (reschedule > 0) {
    feeRows.push(slackTableRow('Reschedule Fee', fmt(reschedule)));
  }

  const tax = getTaxAmount(pricing);
  if (tax > 0) feeRows.push(slackTableRow('Tax', fmt(tax)));

  const totals = resolveBookingPaymentTotals(
    bookingDetail,
    options?.amountPaidThisSession,
  );

  const summaryBlock: string[] = [...feeRows];
  if (summaryBlock.length > 0) summaryBlock.push('────────────────────────');
  summaryBlock.push(slackTableRow('Booking Total', fmt(totals.bookingTotal)));
  summaryBlock.push(
    slackTableRow('Paid This Payment', fmt(totals.paidThisSession)),
  );
  summaryBlock.push(slackTableRow('Total Paid to Date', fmt(totals.totalPaid)));
  summaryBlock.push(slackTableRow('Balance Due', fmt(totals.balanceDue)));

  const sections: string[] = [];
  if (lodgingLines.length > 0) {
    sections.push('*Lodging*');
    sections.push(...lodgingLines);
    sections.push('');
  }

  sections.push('*Payment Summary*');
  sections.push(wrapSlackCodeBlock(summaryBlock));

  if (totals.balanceDue > 0.5) {
    sections.push('');
    sections.push(
      `*Balance remaining:* ${fmt(totals.balanceDue)}  ·  *Total paid to date:* ${fmt(totals.totalPaid)}`,
    );
  } else if (totals.totalPaid > 0) {
    sections.push('');
    sections.push(`*Fully paid:* ${fmt(totals.totalPaid)}`);
  }

  return sections.join('\n');
}

/** Resolve guest display name from booking units (primary guest on any unit). */
export function resolveGuestNameFromBookingUnits(units: any[]): string {
  const sorted = sortBookingUnitsForEmail(units || []);
  for (const u of sorted) {
    const list = Array.isArray(u?.guests) ? u.guests : [];
    for (const g of list) {
      const name = [g?.firstName, g?.lastName]
        .map((s) => String(s ?? '').trim())
        .filter(Boolean)
        .join(' ');
      if (name) return name;
    }
  }
  return '';
}

export function sortBookingUnitsForEmail(units: any[]): any[] {
  return [...units].sort((a, b) =>
    shortUnitLabelForEmail(a).localeCompare(
      shortUnitLabelForEmail(b),
      undefined,
      {
        numeric: true,
        sensitivity: 'base',
      },
    ),
  );
}

export const BOOKING_EMAIL_THEME = {
  mailOrange: '#F5A039',
  mailGreen: '#10B981',
  mailBorder: '#E5E7EB',
  mailBgPage: '#F9FAFB',
  mailBgCard: '#FFFFFF',
  mailBookingBarBg: '#FEF3C7',
  mailTableHeaderBg: '#FEF3C7',
  mailSupportBg: '#FFFBEB',
  mailFont:
    "'Poppins', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, Helvetica, sans-serif",
  mailTextDark: '#1f2937',
  mailTextMuted: '#6b7280',
  mailLabel: '#9ca3af',
};

export type BookingEmailTheme = typeof BOOKING_EMAIL_THEME;

export function escBookingMailHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveBookingMailLogoUrl(config: ConfigService): string {
  return resolveBookingEmailLogoUrls(config).lightLogoUrl;
}

/** Light + dark logo URLs for booking confirmation email headers (dark-mode safe). */
export function resolveBookingEmailLogoUrls(config: ConfigService): {
  lightLogoUrl: string;
  darkLogoUrl: string;
} {
  const webBaseUrl =
    config.get<string>('WEB_BASE_URL') ||
    config.get<string>('FRONTEND_URL') ||
    'http://localhost:3000';
  const base = webBaseUrl.replace(/\/$/, '');
  const rawLogo = String(
    config.get<string>('AOAP_LOGO_PATH') ||
      config.get<string>('AOAP_INVOICE_LOGO_PATH') ||
      config.get<string>('EMAIL_LOGO_URL') ||
      '',
  ).trim();
  const lightLogoUrl = /^https?:\/\//i.test(rawLogo)
    ? rawLogo
    : `${base}/images/AOA-icon-blk-text-transparent.webp`;
  return {
    lightLogoUrl,
    darkLogoUrl: `${base}/images/AOA-icon-white-text-transparent.png`,
  };
}

export const BOOKING_EMAIL_COLOR_SCHEME_HEAD = `
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light" />`;

/** Logo + status row for booking confirmation emails (Gmail/Apple dark-mode safe). */
export function buildBookingConfirmationEmailHeaderHtml(options: {
  lightLogoUrl: string;
  darkLogoUrl: string;
  statusLabel: string;
  mailFont: string;
  mailOrange?: string;
}): string {
  const esc = escBookingMailHtml;
  const orange = options.mailOrange ?? BOOKING_EMAIL_THEME.mailOrange;
  const font = options.mailFont;

  return `
    <style type="text/css">
      @media (prefers-color-scheme: dark) {
        .aoap-mail-header-row { background-color:#000000 !important; }
        .aoap-mail-header-row td { background-color:#000000 !important; }
        .aoap-mail-logo-light { display:none !important; width:0 !important; max-height:0 !important; overflow:hidden !important; }
        .aoap-mail-logo-dark { display:block !important; width:auto !important; max-width:200px !important; max-height:none !important; overflow:visible !important; }
      }
      [data-ogsc] .aoap-mail-logo-light { display:none !important; }
      [data-ogsc] .aoap-mail-logo-dark { display:block !important; max-width:200px !important; }
    </style>
    <table role="presentation" class="aoap-mail-header-row" width="100%" cellpadding="0" cellspacing="0" style="width:100%; border-collapse:collapse; margin-bottom:18px; background-color:#FFFFFF;" bgcolor="#FFFFFF">
      <tr>
        <td style="vertical-align:middle; padding:0; background-color:#FFFFFF;" bgcolor="#FFFFFF">
          <img class="aoap-mail-logo-light" src="${esc(options.lightLogoUrl)}" alt="America's Outdoor Adventure Park" width="200" height="52" style="display:block; max-width:200px; height:auto; border:0;" />
          <img class="aoap-mail-logo-dark" src="${esc(options.darkLogoUrl)}" alt="America's Outdoor Adventure Park" width="200" height="52" style="display:none; max-width:200px; width:0; max-height:0; overflow:hidden; height:auto; border:0;" />
        </td>
        <td style="text-align:right; vertical-align:middle; padding:0; background-color:#FFFFFF; white-space:nowrap;" bgcolor="#FFFFFF">
          <span style="display:inline-block; width:7px; height:7px; border-radius:50%; background-color:${orange}; margin-right:7px; vertical-align:middle; font-size:0; line-height:0;">&nbsp;</span><span style="font-family:${font}; font-size:13px; font-weight:500; color:${orange}; letter-spacing:0.01em; vertical-align:middle; line-height:1.3;">${esc(options.statusLabel)}</span>
        </td>
      </tr>
    </table>`;
}

function stripHtmlForEmail(html: string, maxLen: number): string {
  const plain = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1)}…`;
}

function shortUnitLabelForEmail(unit: any): string {
  return formatUnitCodeForDisplay(unit);
}

function productGroupKey(unit: any): string {
  return unit?.product?.productId != null &&
    String(unit.product.productId).trim()
    ? `pid:${String(unit.product.productId)}`
    : `pname:${String(unit?.product?.name || 'unknown')}`;
}

/** Units from booking detail, with pricing-breakdown fallback when units are missing. */
export function resolveUnitsForBookingEmail(bookingDetail: any): any[] {
  const units = Array.isArray(bookingDetail?.units)
    ? bookingDetail.units.filter(Boolean)
    : [];
  if (units.length > 0) return units;

  const items = Array.isArray(bookingDetail?.pricing?.pricingBreakdown?.items)
    ? bookingDetail.pricing.pricingBreakdown.items
    : [];
  if (items.length === 0) return [];

  return items.map((it: any, idx: number) => {
    const unitCode = String(it.unitCode || it.unitName || '').trim();
    const productName = String(
      it.productName || it.title || it.name || 'Accommodation',
    ).trim();
    return {
      bookingUnitId: it.bookingUnitId || `pb-${idx}`,
      productId: it.productId,
      unitId: it.unitId,
      guestsCount: Number(
        it.guestsCount ?? it.guestCount ?? bookingDetail?.totalGuests ?? 1,
      ),
      quantity: Number(it.quantity ?? 1),
      attribute: it.attribute,
      rateSnapshot:
        it.rateSnapshot ??
        (it.itemTotal != null
          ? {
              lineTotal: Number(it.itemTotal),
              totalMinPrice: Number(it.itemTotal),
            }
          : undefined),
      product: {
        productId: it.productId,
        name: productName,
        productCode: it.productCode,
      },
      unit: unitCode
        ? {
            unitId: it.unitId,
            name: unitCode,
            unitCode,
          }
        : null,
    };
  });
}

function resolveUnitImageUrl(u: any): string {
  const x = u as any;
  const raw =
    x?.productImages?.[0]?.url ||
    x?.productImages?.[0]?.mediaUrl ||
    x?.product?.media?.[0]?.url ||
    x?.product?.media?.[0]?.mediaUrl ||
    x?.product?.media?.[0]?.fileUrl ||
    x?.product?.medias?.[0]?.url ||
    x?.product?.medias?.[0]?.mediaUrl ||
    x?.product?.medias?.[0]?.fileUrl ||
    x?.product?.image ||
    x?.product?.imageUrl;
  return typeof raw === 'string' && /^https?:\/\//i.test(raw.trim())
    ? raw.trim()
    : 'https://dummyimage.com/156x108/f2f2f2/a3a3a3.png&text=AOAP';
}

function resolveUnitAddressLine(u: any): string {
  return String(
    (u as any)?.accommodationAddress ||
      (u as any)?.address ||
      u?.product?.shortDescription ||
      u?.product?.description ||
      u?.product?.address ||
      u?.product?.location ||
      u?.unit?.description ||
      '',
  );
}

function resolveUnitLinePrice(
  unit: any,
  bookingDetail: any,
  roomCharge: number,
): number {
  const items = bookingDetail?.pricing?.pricingBreakdown?.items;
  if (Array.isArray(items) && items.length) {
    const match = items.find(
      (i: any) =>
        String(i.productId ?? '') === String(unit?.productId ?? '') ||
        String(i.productId ?? '') === String(unit?.product?.productId ?? ''),
    );
    if (match != null && match.itemTotal != null) {
      return Number(match.itemTotal);
    }
  }
  const rs = unit?.rateSnapshot;
  if (rs && typeof rs.totalMinPrice === 'number')
    return Number(rs.totalMinPrice);
  if (rs && typeof rs.lineTotal === 'number') return Number(rs.lineTotal);
  const units = bookingDetail?.units || [];
  const n = units.length;
  if (n > 0) return Number(roomCharge) / n;
  return 0;
}

export function buildBookingCheckInOutBarHtml(
  bookingDetail: any,
  theme: BookingEmailTheme = BOOKING_EMAIL_THEME,
): string {
  const esc = escBookingMailHtml;
  const {
    mailOrange,
    mailBorder,
    mailBgCard,
    mailTextDark,
    mailTextMuted,
    mailLabel,
  } = theme;

  const checkInDate = bookingDetail?.checkInDate
    ? new Date(bookingDetail.checkInDate).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      })
    : '-';
  const checkOutDate = bookingDetail?.checkOutDate
    ? new Date(bookingDetail.checkOutDate).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      })
    : '-';

  const nights =
    bookingDetail?.checkInDate && bookingDetail?.checkOutDate
      ? Math.max(
          1,
          Math.round(
            (new Date(bookingDetail.checkOutDate).getTime() -
              new Date(bookingDetail.checkInDate).getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        )
      : 1;

  const unitsForContact = resolveUnitsForBookingEmail(bookingDetail);
  const firstUnit = unitsForContact[0] || {};
  const policyIn =
    (firstUnit as any)?.policySnapshot?.checkInTime ??
    (firstUnit as any)?.policy_snapshot?.checkInTime;
  const policyOut =
    (firstUnit as any)?.policySnapshot?.checkOutTime ??
    (firstUnit as any)?.policy_snapshot?.checkOutTime;
  const checkInTimeStr = formatPolicyTimeForBookingEmail(
    policyIn ?? bookingDetail?.checkInTime,
    '3:00 PM',
  );
  const checkOutTimeStr = formatPolicyTimeForBookingEmail(
    policyOut ?? bookingDetail?.checkOutTime,
    '11:00 AM',
  );

  return `
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:12px; background:${mailBgCard};">
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="width:38%; padding:0 8px 0 0; vertical-align:top;">
            <p style="margin:0; font-size:9px; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase;">Check-in</p>
            <p style="margin:6px 0 0 0; font-size:17px; font-weight:700; color:${mailTextDark};">${esc(checkInDate)}</p>
            <p style="margin:4px 0 0 0; font-size:11px; color:${mailTextMuted};">From ${esc(checkInTimeStr)}</p>
          </td>
          <td style="width:24%; text-align:center; vertical-align:middle;">
            <span style="display:inline-block; background:${mailOrange}; color:#fff; font-size:9px; font-weight:700; letter-spacing:0.08em; padding:6px 12px; border-radius:999px; text-transform:uppercase;">${nights} nights</span>
            <div style="margin-top:6px; font-size:13px; color:${mailOrange}; line-height:1;">↓</div>
          </td>
          <td style="width:38%; padding:0 0 0 8px; text-align:right; vertical-align:top;">
            <p style="margin:0; font-size:9px; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase;">Check-out</p>
            <p style="margin:6px 0 0 0; font-size:17px; font-weight:700; color:${mailTextDark};">${esc(checkOutDate)}</p>
            <p style="margin:4px 0 0 0; font-size:11px; color:${mailTextMuted};">By ${esc(checkOutTimeStr)}</p>
          </td>
        </tr>
      </table>
    </div>`;
}

export function buildBookingCodeBarHtml(
  bookingCode: string,
  theme: BookingEmailTheme = BOOKING_EMAIL_THEME,
): string {
  const esc = escBookingMailHtml;
  const { mailBorder, mailBookingBarBg, mailLabel, mailTextDark } = theme;

  return `
    <div style="background:${mailBookingBarBg}; border-radius:8px; padding:12px 16px; margin-bottom:20px; border:1px solid ${mailBorder};">
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="padding:0; vertical-align:middle;">
            <p style="margin:0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Booking code</p>
          </td>
          <td style="padding:0; text-align:right; vertical-align:middle;">
            <p style="margin:0; font-size:15px; font-weight:700; letter-spacing:0.06em; color:${mailTextDark}; text-transform:uppercase;">${esc(bookingCode)}</p>
          </td>
        </tr>
      </table>
    </div>`;
}

export function buildBookingAccommodationBlocksHtml(
  bookingDetail: any,
  theme: BookingEmailTheme = BOOKING_EMAIL_THEME,
): string {
  const esc = escBookingMailHtml;
  const {
    mailOrange,
    mailBorder,
    mailBgCard,
    mailBgPage,
    mailTableHeaderBg,
    mailTextDark,
    mailTextMuted,
    mailLabel,
  } = theme;

  const unitsForContact = resolveUnitsForBookingEmail(bookingDetail);
  const firstUnit = unitsForContact[0] || {};
  const unitType = String(
    firstUnit?.unit?.name || firstUnit?.unit?.unitCode || '',
  ).trim();

  const pricing = bookingDetail?.pricing || {};
  const roomCharge = Number(
    pricing.subtotal ?? bookingDetail?.totalAmount ?? 0,
  );

  const productDetailsPrimaryForGroup = (u0: any): string => {
    const short = String(u0?.product?.shortDescription || '').trim();
    if (short) return stripHtmlForEmail(short, 500);
    const longDesc = String(u0?.product?.description || '').trim();
    if (longDesc) return stripHtmlForEmail(longDesc, 500);
    return '';
  };

  const unitGroups: any[][] = [];
  const groupOrder: string[] = [];
  for (const unit of unitsForContact) {
    const k = productGroupKey(unit);
    let gi = groupOrder.indexOf(k);
    if (gi < 0) {
      groupOrder.push(k);
      unitGroups.push([]);
      gi = unitGroups.length - 1;
    }
    unitGroups[gi].push(unit);
  }

  const currency = String(pricing.currency || 'USD').toUpperCase();
  const moneyInvoice = (value: number) => {
    const n = Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${currency} ${n}`;
  };

  if (unitGroups.length === 0) {
    const unitLine = unitType ? esc(unitType) : '—';
    return `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgCard};">
      <p style="margin:6px 0 0 0; font-size:11px; font-weight:700; color:${mailOrange}; text-transform:uppercase; letter-spacing:0.06em;">UNIT : ${unitLine}</p>
      <p style="margin:8px 0 0 0; font-size:13px; color:${mailTextMuted}; line-height:1.45;">Accommodation details are not available for this booking.</p>
    </div>`;
  }

  return unitGroups
    .map((us) => {
      const u0 = us[0];
      const title = String(u0?.product?.name || 'Your accommodation');
      const detailsBody = productDetailsPrimaryForGroup(u0);
      const productDetailsBlockHtml = detailsBody
        ? `<p style="margin:4px 0 0 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Product details</p>
          <p style="margin:2px 0 0 0; font-size:11px; font-weight:600; color:#4b5563; line-height:1.45;">${esc(detailsBody)}</p>`
        : '';
      const img = resolveUnitImageUrl(u0);
      const addr = resolveUnitAddressLine(u0);
      const mapsQuery = encodeURIComponent(
        addr || "America's Outdoor Adventure Park",
      );
      const mapViewHtml =
        addr.trim().length > 0
          ? `<a href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" style="color:${mailOrange}; font-weight:700; font-size:11px; text-decoration:none; letter-spacing:0.06em;">MAP VIEW</a>`
          : '';
      const sortedUnits = sortBookingUnitsForEmail(us);
      const unitLine = sortedUnits.map(shortUnitLabelForEmail).join(' · ');
      const groupGuests = sumGuestHeadcountForUnits(sortedUnits);
      const groupRooms = us.reduce(
        (sum: number, u: any) => sum + Math.max(1, Number(u?.quantity || 1)),
        0,
      );
      const unitDetailRows = sortedUnits
        .map((u) => {
          const unitLabel = shortUnitLabelForEmail(u);
          const breakdown = formatUnitGuestBreakdownForEmail(u, ', ');
          const polIn =
            (u as any)?.policySnapshot?.checkInTime ??
            (u as any)?.policy_snapshot?.checkInTime;
          const polOut =
            (u as any)?.policySnapshot?.checkOutTime ??
            (u as any)?.policy_snapshot?.checkOutTime;
          const cabinCheckIn = formatPolicyTimeForBookingEmail(
            polIn ?? bookingDetail?.checkInTime,
            '3:00 PM',
          );
          const cabinCheckOut = formatPolicyTimeForBookingEmail(
            polOut ?? bookingDetail?.checkOutTime,
            '11:00 AM',
          );
          const cabinTimesHtml = `<span style="display:block;margin-top:6px;font-size:11px;color:${mailTextMuted};line-height:1.4;">Check-in from ${esc(cabinCheckIn)} · Check-out by ${esc(cabinCheckOut)}</span>`;
          const linePrice = resolveUnitLinePrice(u, bookingDetail, roomCharge);
          return `<tr>
            <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextDark}; font-weight:600;">UNIT ${esc(unitLabel)}</td>
            <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextMuted};">${esc(breakdown)}${cabinTimesHtml}</td>
            <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextDark}; font-weight:700; text-align:right;">${esc(moneyInvoice(linePrice))}</td>
          </tr>`;
        })
        .join('');
      return `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgCard};">
        <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
          <tr>
            <td style="width:88px; vertical-align:top; padding-right:4px;"><img src="${esc(img)}" alt="" style="width:76px; height:54px; object-fit:cover; border:1px solid ${mailBorder}; border-radius:6px; display:block;" /></td>
            <td style="vertical-align:top; padding-left:6px;">
              <p style="margin:0; font-size:18px; font-weight:700; color:${mailTextDark}; line-height:1.15; letter-spacing:-0.02em;">${esc(title)}</p>
              ${productDetailsBlockHtml}
              <p style="margin:4px 0 0 0; font-size:11px; color:${mailTextMuted}; line-height:1.45;">${esc(addr)} ${mapViewHtml ? `<span style="margin-left:8px;">${mapViewHtml}</span>` : ''}</p>
              <p style="margin:6px 0 0 0; font-size:11px; font-weight:700; color:${mailOrange}; text-transform:uppercase; letter-spacing:0.08em;">UNIT ${esc(unitLine)}</p>
            </td>
          </tr>
        </table>
        <table style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden; margin-bottom:10px;">
          <tr>
            <td style="width:50%; border-right:1px solid ${mailBorder}; padding:10px 12px; background:${mailBgPage};">
              <p style="margin:0; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Guests</p>
              <p style="margin:4px 0 0 0; font-size:14px; font-weight:700; color:${mailTextDark};">${groupGuests}</p>
            </td>
            <td style="width:50%; padding:10px 12px; background:${mailBgPage};">
              <p style="margin:0; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Duration</p>
              <p style="margin:4px 0 0 0; font-size:14px; font-weight:700; color:${mailTextDark};">${groupRooms} Classic</p>
            </td>
          </tr>
        </table>
        <table style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden;">
          <tr>
            <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Unit No.</td>
            <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Description</td>
            <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; text-align:right;">Total Price</td>
          </tr>
          ${unitDetailRows}
        </table>
      </div>`;
    })
    .join('');
}

export function buildBookingPaymentSummaryHtml(
  bookingDetail: any,
  theme: BookingEmailTheme = BOOKING_EMAIL_THEME,
): string {
  const esc = escBookingMailHtml;
  const { mailBorder, mailGreen, mailTextDark, mailLabel } = theme;

  const checkInDate = bookingDetail?.checkInDate
    ? new Date(bookingDetail.checkInDate)
    : null;
  const checkOutDate = bookingDetail?.checkOutDate
    ? new Date(bookingDetail.checkOutDate)
    : null;
  const nights =
    checkInDate && checkOutDate
      ? Math.max(
          1,
          Math.round(
            (checkOutDate.getTime() - checkInDate.getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        )
      : 1;

  const unitsForContact = resolveUnitsForBookingEmail(bookingDetail);
  const partySize =
    Number(bookingDetail?.totalGuests || 0) ||
    unitsForContact.reduce(
      (sum: number, unit: any) =>
        sum +
        Math.max(1, Number(unit?.guestsCount || 1)) *
          Math.max(1, Number(unit?.quantity || 1)),
      0,
    ) ||
    1;

  const pricing = bookingDetail?.pricing || {};
  const roomCharge = Number(
    pricing.subtotal ?? bookingDetail?.totalAmount ?? 0,
  );
  const petFee = getPetFeeAmount(pricing);
  const memberDiscount = Number(pricing.discountAmount || 0);
  const cleaningFee = Number(pricing.serviceFee || 0);
  const taxAmount = getTaxAmount(pricing);
  const finalizationFee = Number(
    (pricing as { rescheduleFee?: number }).rescheduleFee ??
      (pricing as { reschedule_fee?: number }).reschedule_fee ??
      (pricing as { finalizationFee?: number }).finalizationFee ??
      0,
  );
  const totalCharged = Number(
    pricing.totalAmount ?? bookingDetail?.totalAmount ?? 0,
  );
  const currency = String(pricing.currency || 'USD').toUpperCase();
  const moneyInvoice = (value: number) => {
    const n = Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${currency} ${n}`;
  };

  const petFeeLabel = buildPetFeeLineLabelFromTotal(
    getLineItemsForPetFeeLabel(bookingDetail),
    petFee,
  );
  const petFeeRow =
    petFee > 0
      ? `<tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">${esc(petFeeLabel)}</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${esc(moneyInvoice(petFee))}</td></tr>`
      : '';

  const taxRow =
    taxAmount > 0
      ? `<tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Taxes</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${moneyInvoice(taxAmount)}</td></tr>`
      : '';

  return `
    <p style="margin:4px 0 8px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Payment summary</p>
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:4px;">
      <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Room Charge (${nights} night${nights === 1 ? '' : 's'})</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${esc(moneyInvoice(roomCharge))}</td></tr>
      ${petFeeRow}
      <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Member Discount</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:600; color:${mailGreen};">- ${esc(moneyInvoice(memberDiscount))}</td></tr>
      <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Cleaning Fee</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${esc(moneyInvoice(cleaningFee))}</td></tr>
      <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Finalization Fee</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${esc(moneyInvoice(finalizationFee))}</td></tr>
      ${taxRow}
    </table>
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:18px; border-top:2px solid ${mailBorder};">
      <tr>
        <td style="padding:14px 0 0 0; font-size:18px; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">Total Charged</td>
        <td style="padding:14px 0 0 0; text-align:right; font-size:22px; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">${esc(moneyInvoice(totalCharged))}</td>
      </tr>
    </table>`;
}

/** Title + value row (cart / booking-confirmation page style). */
export function buildEmailLabelValueRow(
  label: string,
  value: string,
  theme: BookingEmailTheme = BOOKING_EMAIL_THEME,
): string {
  const esc = escBookingMailHtml;
  const { mailTextDark, mailTextMuted } = theme;
  return `
    <div style="margin-bottom:14px;">
      <p style="margin:0; font-size:13px; color:${mailTextMuted}; line-height:1.4;">${esc(label)}</p>
      <p style="margin:4px 0 0 0; font-size:15px; font-weight:600; color:${mailTextDark}; line-height:1.45; white-space:pre-wrap;">${esc(value || '—')}</p>
    </div>`;
}

function buildBookingCancellationEmailShell(params: {
  config: ConfigService;
  statusLabel: string;
  topKicker: string;
  titleMain: string;
  titleAccent: string;
  introHtml: string;
  bodySectionsHtml: string;
  footerNote?: string;
}): string {
  const esc = escBookingMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const {
    mailOrange,
    mailBorder,
    mailBgPage,
    mailBgCard,
    mailFont,
    mailTextDark,
    mailTextMuted,
    mailLabel,
  } = theme;

  const { lightLogoUrl, darkLogoUrl } = resolveBookingEmailLogoUrls(
    params.config,
  );

  return `
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${BOOKING_EMAIL_COLOR_SCHEME_HEAD}
    <title>${esc(params.titleMain)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;0,700;1,700&family=Poppins:ital,wght@0,400;0,600;0,700&display=swap" rel="stylesheet" />
  </head>
  <body style="margin:0; padding:20px 14px; background-color:${mailBgPage}; font-family:${mailFont}; color:${mailTextDark}; -webkit-font-smoothing:antialiased;">
    <div style="max-width:600px; margin:0 auto; background:${mailBgCard}; border:1px solid ${mailBorder}; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      <div style="padding:20px 22px 24px;">
        ${buildBookingConfirmationEmailHeaderHtml({
          lightLogoUrl,
          darkLogoUrl,
          statusLabel: params.statusLabel,
          mailFont,
          mailOrange,
        })}

        <p style="margin:0 0 6px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">${esc(params.topKicker)}</p>
        <h1 style="margin:0; font-size:36px; line-height:1.08; font-weight:700; color:${mailTextDark}; letter-spacing:-0.03em;">
          ${params.titleMain}<br/><span style="color:${mailOrange}; font-style:italic; font-weight:700;">${esc(params.titleAccent)}</span>
        </h1>
        <p style="margin:14px 0 20px 0; font-size:13px; color:${mailTextMuted}; line-height:1.55; font-weight:400;">
          ${params.introHtml}
        </p>

        ${params.bodySectionsHtml}

        <p style="margin:16px 0 0 0; font-size:10px; line-height:1.5; color:${mailTextMuted}; text-align:center;">
          ${esc(params.footerNote || 'This is an automated notification from the booking system.')}
        </p>
      </div>
    </div>
  </body>
</html>`;
}

function buildBookingCancellationBodySections(
  bookingDetail: any,
  cancellationReason: string,
  options?: {
    guestName?: string;
    guestEmail?: string;
    cancelledBy?: string;
  },
): string {
  const theme = BOOKING_EMAIL_THEME;
  const { mailBorder, mailBgPage } = theme;
  const bookingCode = String(
    bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
  );

  const guestInfoHtml =
    options?.guestName || options?.guestEmail
      ? `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgPage};">
          ${buildEmailLabelValueRow('Guest name', options.guestName || '—', theme)}
          ${buildEmailLabelValueRow('Guest email', options.guestEmail || '—', theme)}
        </div>`
      : '';

  return `
    ${guestInfoHtml}
    ${buildBookingCodeBarHtml(bookingCode, theme)}
    ${buildBookingCheckInOutBarHtml(bookingDetail, theme)}
    ${buildBookingAccommodationBlocksHtml(bookingDetail, theme)}
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgPage};">
      ${options?.cancelledBy ? buildEmailLabelValueRow('Cancelled by', options.cancelledBy, theme) : ''}
      ${buildEmailLabelValueRow('Cancellation reason', cancellationReason || '—', theme)}
    </div>`;
}

/** Guest cancellation email — booking details and cancellation reason. */
export function buildGuestBookingCancellationEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guestName: string,
  cancellationReason: string,
): string {
  const esc = escBookingMailHtml;
  const bookingCode = String(
    bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
  );
  const firstName =
    String(guestName || '')
      .trim()
      .split(/\s+/)[0] || 'Guest';

  return buildBookingCancellationEmailShell({
    config,
    statusLabel: 'Booking cancelled',
    topKicker: 'Booking cancellation',
    titleMain: 'Your booking has been',
    titleAccent: 'cancelled.',
    introHtml: `Hello <strong>${esc(firstName)}</strong>, your reservation <strong>${esc(bookingCode)}</strong> has been cancelled. The booking details and cancellation reason are below.`,
    bodySectionsHtml: buildBookingCancellationBodySections(
      bookingDetail,
      cancellationReason,
    ),
    footerNote:
      'If you have questions about this cancellation, please contact us using the number on our website.',
  });
}

/** Admin cancellation email — guest info, booking details, and cancellation reason. */
export function buildAdminBookingCancellationEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guestName: string,
  guestEmail: string,
  cancellationReason: string,
  cancelledBy: string,
): string {
  const esc = escBookingMailHtml;
  const bookingCode = String(
    bookingDetail?.bookingCode || bookingDetail?.bookingId || '',
  );
  const cancelledByLabel = String(cancelledBy || 'Admin').trim() || 'Admin';

  return buildBookingCancellationEmailShell({
    config,
    statusLabel: 'Booking cancelled',
    topKicker: 'Admin notification',
    titleMain: 'Booking',
    titleAccent: 'cancelled.',
    introHtml: `Booking <strong style="color:${BOOKING_EMAIL_THEME.mailTextDark};">${esc(bookingCode)}</strong> was cancelled by <strong style="color:${BOOKING_EMAIL_THEME.mailTextDark};">${esc(cancelledByLabel)}</strong>. Guest and booking details are below.`,
    bodySectionsHtml: buildBookingCancellationBodySections(
      bookingDetail,
      cancellationReason,
      { guestName, guestEmail, cancelledBy: cancelledByLabel },
    ),
    footerNote:
      'This is an automated notification from the admin booking system.',
  });
}
