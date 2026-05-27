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
  mailOrange: '#F59E0B',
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
  return /^https?:\/\//i.test(rawLogo)
    ? rawLogo
    : `${base}/images/AOA-icon-blk-text-transparent.webp`;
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
      <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Subtotal</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${esc(moneyInvoice(roomCharge))}</td></tr>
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
