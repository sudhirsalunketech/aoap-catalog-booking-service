/**
 * Inline HTML builder for guest booking confirmation (admin flow).
 * Styling aligned with aoap-payment-service payment confirmation email.
 */
import { bookingRequiresWaiverReminder, Guest } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';

function escMailHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  const name = String(unit?.unit?.name || '').trim();
  const code = String(unit?.unit?.unitCode || '').trim();
  const raw = name || code;
  if (!raw) return 'Unit';
  if (raw.startsWith('STAY_CABINS_')) {
    const without = raw.replace(/^STAY_CABINS_/, '');
    return without.split('_').pop() || without;
  }
  if (raw.includes('_')) return raw.split('_').pop() || raw;
  return raw;
}

function productGroupKey(unit: any): string {
  return unit?.product?.productId != null &&
    String(unit.product.productId).trim()
    ? `pid:${String(unit.product.productId)}`
    : `pname:${String(unit?.product?.name || 'unknown')}`;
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

function formatPolicyTime(t: string | undefined, fallback: string): string {
  if (!t || typeof t !== 'string') return fallback;
  const parts = t.split(':').map((x) => Number(x));
  if (!parts.length || Number.isNaN(parts[0])) return fallback;
  const d = new Date();
  d.setHours(parts[0], parts[1] || 0, 0, 0);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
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

export function buildGuestBookingConfirmationEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guest: Guest,
  resolveGuestDisplayName: (bd: any, g: Guest) => string,
  options?: {
    isPaymentPending?: boolean;
    paymentUrl?: string | null;
  },
): string {
  const esc = escMailHtml;

  const mailOrange = '#F59E0B';
  const mailGreen = '#10B981';
  const mailBorder = '#E5E7EB';
  const mailBgPage = '#F9FAFB';
  const mailBgCard = '#FFFFFF';
  const mailBookingBarBg = '#FEF3C7';
  const mailTableHeaderBg = '#FEF3C7';
  const mailSupportBg = '#FFFBEB';
  const mailFont =
    "'Poppins', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, Helvetica, sans-serif";
  const mailTextDark = '#1f2937';
  const mailTextMuted = '#6b7280';
  const mailLabel = '#9ca3af';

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
  const logoMailUrl = /^https?:\/\//i.test(rawLogo)
    ? rawLogo
    : `${base}/images/AOA-icon-blk-text-transparent.webp`;

  const directionsUrl =
    config.get<string>('AOAP_DIRECTIONS_URL') ||
    'https://www.google.com/maps/search/?api=1&query=Americas+Outdoor+Adventure+Park+Jay+OK';
  const supportPhone =
    config.get<string>('SUPPORT_PHONE') ||
    config.get<string>('SUPPORT_PHONE_NO') ||
    '';
  const signWaiverUrl = (
    config.get<string>('SIGNWAIVER_URL') ||
    config.get<string>('SIGN_WAIVER_URL') ||
    config.get<string>('SMARTWAIVER_URL') ||
    ''
  ).trim();
  const signWaiverLinkText =
    config.get<string>('SIGNWAIVER_LINK_TEXT')?.trim() ||
    'Click to sign your waiver';
  const emailSignatureUrl = (
    config.get<string>('EMAIL_SIGNATURE_LINK') ||
    config.get<string>('MAIL_SIGNATURE_URL') ||
    ''
  ).trim();
  const bookingDetailsButtonText =
    config.get<string>('BOOKING_DETAILS_BUTTON_TEXT')?.trim() ||
    'Booking details';
  const payNowButtonText =
    config.get<string>('BOOKING_PAY_NOW_BUTTON_TEXT')?.trim() || 'Pay now';

  const bookingIdStr = String(bookingDetail.bookingId ?? '');
  const isPaymentPending = Boolean(options?.isPaymentPending);
  const paymentUrl = String(options?.paymentUrl || '').trim();
  const hasPaymentUrl = /^https?:\/\//i.test(paymentUrl);
  const bookingCodeForMail = String(
    bookingDetail.bookingCode || bookingDetail.bookingId || '',
  );

  let bookingDetailsUrl = `${base}/booking-details?booking-code=${encodeURIComponent(bookingCodeForMail)}`;
  const detailsTmpl = config.get<string>('BOOKING_DETAILS_LINK')?.trim();
  if (detailsTmpl) {
    bookingDetailsUrl = detailsTmpl
      .replace(/\{bookingId\}/g, bookingIdStr)
      .replace(/\{bookingCode\}/g, bookingCodeForMail);
  }

  const guestDisplayName = resolveGuestDisplayName(bookingDetail, guest);
  const firstName =
    String(guest?.profile?.firstName || '').trim() ||
    guestDisplayName.split(/\s+/)[0] ||
    'Guest';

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

  const nights =
    bookingDetail.checkInDate && bookingDetail.checkOutDate
      ? Math.max(
          1,
          Math.round(
            (new Date(bookingDetail.checkOutDate).getTime() -
              new Date(bookingDetail.checkInDate).getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        )
      : 1;

  const unitsForContact = Array.isArray(bookingDetail.units)
    ? bookingDetail.units
    : [];
  const firstUnit = unitsForContact[0] || {};
  const policyIn =
    (firstUnit as any)?.policySnapshot?.checkInTime ??
    (firstUnit as any)?.policy_snapshot?.checkInTime;
  const policyOut =
    (firstUnit as any)?.policySnapshot?.checkOutTime ??
    (firstUnit as any)?.policy_snapshot?.checkOutTime;
  const checkInTimeStr = formatPolicyTime(policyIn, '3:00 PM');
  const checkOutTimeStr = formatPolicyTime(policyOut, '11:00 AM');

  const partySize =
    Number(bookingDetail.totalGuests || 0) ||
    unitsForContact.reduce(
      (sum: number, unit: any) =>
        sum +
        Math.max(1, Number(unit?.guestsCount || 1)) *
          Math.max(1, Number(unit?.quantity || 1)),
      0,
    ) ||
    1;

  const pricing = bookingDetail.pricing || {};
  const roomCharge = Number(pricing.subtotal ?? bookingDetail.totalAmount ?? 0);
  const memberDiscount = Number(pricing.discountAmount || 0);
  const cleaningFee = Number(pricing.serviceFee || 0);
  const taxAmount = Number(pricing.taxAmount || 0);
  const finalizationFee = Number(
    (pricing as { rescheduleFee?: number }).rescheduleFee ??
      (pricing as { reschedule_fee?: number }).reschedule_fee ??
      (pricing as { finalizationFee?: number }).finalizationFee ??
      0,
  );
  const totalCharged = Number(
    pricing.totalAmount ?? bookingDetail.totalAmount ?? 0,
  );
  const currency = String(pricing.currency || 'USD').toUpperCase();

  const taxPercent =
    roomCharge > 0 ? Number(((taxAmount / roomCharge) * 100).toFixed(1)) : 0;

  const moneyInvoice = (value: number) => {
    const n = Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${currency} ${n}`;
  };

  const unitType = String(
    firstUnit?.unit?.name || firstUnit?.unit?.unitCode || '-',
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

  const accommodationBlocksHtml =
    unitGroups.length === 0
      ? `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgCard};">
              <p style="margin:0; font-size:16px; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">Your accommodation</p>
              <p style="margin:6px 0 0 0; font-size:11px; font-weight:700; color:${mailOrange}; text-transform:uppercase; letter-spacing:0.06em;">UNIT : ${esc(unitType)}</p>
            </div>`
      : unitGroups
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
            const unitLine = us.map(shortUnitLabelForEmail).join(' · ');
            const groupGuests = us.reduce(
              (sum: number, u: any) =>
                sum +
                Math.max(1, Number(u?.guestsCount || 1)) *
                  Math.max(1, Number(u?.quantity || 1)),
              0,
            );
            const groupRooms = us.reduce(
              (sum: number, u: any) =>
                sum + Math.max(1, Number(u?.quantity || 1)),
              0,
            );
            const unitDetailRows = us
              .map((u) => {
                const unitLabel = shortUnitLabelForEmail(u);
                const attr = u.attribute ?? {};
                const adultsCount = Math.max(
                  0,
                  Number(attr.adult ?? u.guestsCount ?? 0),
                );
                const childrenCount = Math.max(0, Number(attr.child ?? 0));
                const petsCount = Math.max(0, Number(attr.pet ?? 0));
                const breakdown = `${adultsCount} Adult${adultsCount === 1 ? '' : 's'}, ${childrenCount} Child${childrenCount === 1 ? '' : 'ren'}, ${petsCount} Pet${petsCount === 1 ? '' : 's'}`;
                const polIn =
                  (u as any)?.policySnapshot?.checkInTime ??
                  (u as any)?.policy_snapshot?.checkInTime;
                const polOut =
                  (u as any)?.policySnapshot?.checkOutTime ??
                  (u as any)?.policy_snapshot?.checkOutTime;
                const cabinCheckIn = formatPolicyTime(polIn, '3:00 PM');
                const cabinCheckOut = formatPolicyTime(polOut, '11:00 AM');
                const cabinTimesHtml = `<span style="display:block;margin-top:6px;font-size:11px;color:${mailTextMuted};line-height:1.4;">Check-in from ${esc(cabinCheckIn)} · Check-out by ${esc(cabinCheckOut)}</span>`;
                const linePrice = resolveUnitLinePrice(
                  u,
                  bookingDetail,
                  roomCharge,
                );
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

  const taxRow =
    taxAmount > 0
      ? `<tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Tax (${taxPercent}%)</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${moneyInvoice(taxAmount)}</td></tr>`
      : '';

  const specialRequestsBlock = bookingDetail.specialRequests
    ? `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:12px 14px; margin:0 0 18px 0; background:#FFFBEB;">
        <p style="margin:0 0 6px 0; font-size:9px; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase;">Special requests</p>
        <p style="margin:0; font-size:13px; color:${mailTextDark}; line-height:1.5;">${esc(String(bookingDetail.specialRequests))}</p>
      </div>`
    : '';

  const includeWaiverReminder = bookingRequiresWaiverReminder(bookingDetail);
  const waiverBlock =
    emailSignatureUrl || (signWaiverUrl && includeWaiverReminder)
      ? `<table role="presentation" style="width:100%; border-collapse:collapse; margin-top:14px;">
                  ${
                    signWaiverUrl && includeWaiverReminder
                      ? `<tr>
                    <td style="padding:10px 0 4px; font-size:12px; text-align:center; color:${mailTextMuted}; line-height:1.5;">
                      Complete your waiver online before arrival.
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:8px 0 16px; text-align:center;">
                      <a href="${esc(signWaiverUrl)}" style="display:inline-block; text-align:center; background:${mailOrange}; color:#fff; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:0.06em; padding:12px 24px; border-radius:8px;">${esc(signWaiverLinkText)}</a>
                    </td>
                  </tr>`
                      : ''
                  }
                  ${
                    emailSignatureUrl
                      ? `<tr>
                    <td style="padding:6px 0; font-size:12px; text-align:center;">
                      <a href="${esc(emailSignatureUrl)}" style="color:${mailTextDark}; font-weight:600; text-decoration:underline;">Email signature</a>
                    </td>
                  </tr>`
                      : ''
                  }
                </table>`
      : '';

  const statusLabel = isPaymentPending
    ? 'Payment Pending'
    : 'Booking Confirmed';
  const topKicker = isPaymentPending
    ? 'Payment required'
    : 'Booking confirmation';
  const titleMain = isPaymentPending ? 'Complete payment' : 'Your adventure';
  const titleAccent = isPaymentPending ? 'to book your stay.' : 'confirmed.';
  const introText = isPaymentPending
    ? `Hello ${esc(firstName)}, one step left - complete your payment to confirm your stay at America's Outdoor Adventure Park.`
    : `Hello ${esc(firstName)}, you're all set. We've reserved your stay at America's Outdoor Adventure Park and can't wait to host you.`;

  return `
        <html>
          <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <title>${isPaymentPending ? 'Payment pending' : 'Booking confirmed'}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
            <link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,600;0,700;1,700&family=Poppins:ital,wght@0,400;0,600;0,700&display=swap" rel="stylesheet" />
          </head>
          <body style="margin:0; padding:20px 14px; background-color:${mailBgPage}; font-family:${mailFont}; color:${mailTextDark}; -webkit-font-smoothing:antialiased;">
            <div style="max-width:600px; margin:0 auto; background:${mailBgCard}; border:1px solid ${mailBorder}; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
              <div style="padding:20px 22px 24px;">
                <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:18px;">
                  <tr>
                    <td style="vertical-align:middle;">
                      <img src="${esc(logoMailUrl)}" alt="America's Outdoor Adventure Park" width="200" height="52" style="display:block; max-width:200px; height:auto; border:0;" />
                    </td>
                    <td style="text-align:right; vertical-align:middle; font-size:11px; font-weight:600; color:${mailOrange}; letter-spacing:0.02em; white-space:nowrap;">
                      <span style="color:${mailOrange}; font-size:12px; line-height:0; vertical-align:middle;">●</span> ${statusLabel}
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 6px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">${topKicker}</p>
                <h1 style="margin:0; font-size:40px; line-height:1.05; font-weight:700; color:${mailTextDark}; letter-spacing:-0.03em;">
                  ${titleMain}<br/>${isPaymentPending ? '' : 'is '}<span style="color:${mailOrange}; font-style:italic; font-weight:700;">${titleAccent}</span>
                </h1>
                <p style="margin:14px 0 20px 0; font-size:13px; color:${mailTextMuted}; line-height:1.55; font-weight:400;">
                  ${introText}
                </p>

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
                </div>

                <div style="background:${mailBookingBarBg}; border-radius:8px; padding:12px 16px; margin-bottom:20px; border:1px solid ${mailBorder};">
                  <table role="presentation" style="width:100%; border-collapse:collapse;">
                    <tr>
                      <td style="padding:0; vertical-align:middle;">
                        <p style="margin:0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Booking code</p>
                      </td>
                      <td style="padding:0; text-align:right; vertical-align:middle;">
                        <p style="margin:0; font-size:15px; font-weight:700; letter-spacing:0.06em; color:${mailTextDark}; text-transform:uppercase;">${esc(bookingCodeForMail)}</p>
                      </td>
                    </tr>
                  </table>
                </div>

                <p style="margin:0 0 8px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Your accommodation</p>
                ${accommodationBlocksHtml}

                ${specialRequestsBlock}

                <p style="margin:4px 0 8px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Payment summary</p>
                <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:4px;">
                  <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Room Charge (${nights} nights × ${partySize} guests)</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${moneyInvoice(roomCharge)}</td></tr>
                  <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Member Discount</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:600; color:${mailGreen};">- ${moneyInvoice(memberDiscount)}</td></tr>
                  <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Cleaning Fee</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${moneyInvoice(cleaningFee)}</td></tr>
                  <tr><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; font-size:13px; color:${mailTextDark};">Finalization Fee</td><td style="padding:8px 0; border-bottom:1px solid ${mailBorder}; text-align:right; font-size:13px; font-weight:500; color:${mailTextDark};">${moneyInvoice(finalizationFee)}</td></tr>
                  ${taxRow}
                </table>
                <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:18px; border-top:2px solid ${mailBorder};">
                  <tr>
                    <td style="padding:14px 0 0 0; font-size:18px; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">Total Charged</td>
                    <td style="padding:14px 0 0 0; text-align:right; font-size:22px; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">${moneyInvoice(totalCharged)}</td>
                  </tr>
                </table>

                <div style="background:${mailSupportBg}; border-left:4px solid ${mailOrange}; border-radius:0 8px 8px 0; padding:14px 16px; margin:0 0 18px 0;">
                  <table role="presentation" style="width:100%; border-collapse:collapse;">
                    <tr>
                      <td style="font-size:13px; color:${mailTextDark}; line-height:1.45;">
                        <strong style="font-weight:700;">Questions about your stay?</strong><br/>
                        <span style="font-size:12px; color:${mailTextMuted};">For early check-in, amenities, or special requests</span>
                      </td>
                      <td style="text-align:right; vertical-align:middle; color:${mailOrange}; font-size:13px; font-weight:700; white-space:nowrap;">${esc(supportPhone)}</td>
                    </tr>
                  </table>
                </div>

                <table role="presentation" style="width:100%; border-collapse:collapse;">
                  <tr>
                    ${
                      hasPaymentUrl
                        ? `<td style="padding-right:8px; width:33.33%;">
                      <a href="${esc(paymentUrl)}" style="display:block; text-align:center; background:${mailOrange}; color:#fff; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:0.12em; padding:12px 10px; border-radius:8px; text-transform:uppercase;">${esc(payNowButtonText)}</a>
                    </td>`
                        : ''
                    }
                    <td style="${hasPaymentUrl ? 'padding:0 8px; width:33.33%;' : 'padding-right:8px; width:50%;'}">
                      <a href="${esc(bookingDetailsUrl)}" style="display:block; text-align:center; background:${mailOrange}; color:#fff; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:0.12em; padding:12px 10px; border-radius:8px; text-transform:uppercase;">${esc(bookingDetailsButtonText)}</a>
                    </td>
                    <td style="${hasPaymentUrl ? 'padding-left:8px; width:33.33%;' : 'padding-left:8px; width:50%;'}">
                      <a href="${esc(directionsUrl)}" style="display:block; text-align:center; background:${mailBgCard}; color:${mailTextMuted}; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:0.12em; padding:12px 10px; border-radius:8px; border:1px solid ${mailBorder}; text-transform:uppercase;">Get directions</a>
                    </td>
                  </tr>
                </table>
                ${waiverBlock}
                <p style="margin:16px 0 0 0; font-size:10px; line-height:1.5; color:${mailTextMuted}; text-align:center;">
                  Please review your confirmation and saved payment summary. For changes or cancellations, contact us using the number above.
                </p>
              </div>
            </div>
          </body>
        </html>
      `;
}
