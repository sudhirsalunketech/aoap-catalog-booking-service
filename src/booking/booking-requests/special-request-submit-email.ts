import { BookingRequest, Guest } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import {
  BOOKING_EMAIL_THEME,
  buildBookingAccommodationBlocksHtml,
  buildBookingCheckInOutBarHtml,
  buildBookingCodeBarHtml,
  buildBookingPaymentSummaryHtml,
  buildEmailLabelValueRow,
  escBookingMailHtml,
  resolveBookingMailLogoUrl,
} from '../admin-booking/booking-email-shared';

/** Cart / booking-confirmation form labels (same as webportal). */
const SPECIAL_REQUEST_TAG_LABELS = [
  { key: 'earlyArrival' as const, label: 'Early Arrival' },
  { key: 'specialOccasion' as const, label: 'Special Occasion' },
  { key: 'dietarySpecifications' as const, label: 'Dietary Specifications' },
];

function resolveSpecialRequestTags(bookingRequest: BookingRequest): string[] {
  const flags = {
    earlyArrival: bookingRequest.specialRequestEarlyArrival,
    specialOccasion: bookingRequest.specialRequestSpecialOccasion,
    dietarySpecifications: bookingRequest.specialRequestDietary,
  };
  return SPECIAL_REQUEST_TAG_LABELS.filter((t) => flags[t.key]).map(
    (t) => t.label,
  );
}

/**
 * Special request block — title/value layout like cart form on booking confirmation page.
 */
function buildSpecialRequestCartFormHtml(
  bookingRequest: BookingRequest,
  extras?: {
    memorableStayRequest?: string;
    estimatedArrivalTimeText?: string;
    submittedAt?: string;
    showAdminMeta?: boolean;
  },
): string {
  const esc = escBookingMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const { mailOrange, mailBorder, mailSupportBg, mailTextDark, mailLabel } =
    theme;

  const tags = resolveSpecialRequestTags(bookingRequest);
  const tagsHtml =
    tags.length > 0
      ? tags
          .map(
            (label) =>
              `<span style="display:inline-block; background:${mailOrange}; color:#fff; font-size:11px; font-weight:600; padding:6px 12px; border-radius:999px; margin:0 8px 8px 0;">${esc(label)}</span>`,
          )
          .join('')
      : `<span style="font-size:13px; color:${theme.mailTextMuted};">No checkbox options selected.</span>`;

  const memorable =
    bookingRequest.bookingRequestMessage?.trim() ||
    extras?.memorableStayRequest?.trim() ||
    '—';

  const eta =
    extras?.estimatedArrivalTimeText?.trim() ||
    (bookingRequest.specialRequestEstimatedArrival
      ? new Date(bookingRequest.specialRequestEstimatedArrival).toLocaleString(
          'en-US',
        )
      : '—');

  const iata = bookingRequest.specialRequestIataNumber?.trim() || '—';

  const adminMetaHtml = extras?.showAdminMeta
    ? `
      ${buildEmailLabelValueRow('Request #', `#${bookingRequest.bookingRequestId}`, theme)}
      ${buildEmailLabelValueRow('Status', String(bookingRequest.bookingRequestStatus), theme)}
      ${buildEmailLabelValueRow('Submitted at', extras?.submittedAt || '—', theme)}
    `
    : '';

  return `
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:16px 18px; margin:0 0 18px 0; background:${mailSupportBg};">
      <p style="margin:0 0 12px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Special requests</p>
      <div style="margin-bottom:16px;">${tagsHtml}</div>
      ${adminMetaHtml}
      ${buildEmailLabelValueRow('What would make your stay memorable?', memorable, theme)}
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="width:50%; padding-right:12px; vertical-align:top;">
            ${buildEmailLabelValueRow('IATA #', iata, theme)}
          </td>
          <td style="width:50%; padding-left:12px; vertical-align:top;">
            ${buildEmailLabelValueRow('Estimated Time of Arrival', eta, theme)}
          </td>
        </tr>
      </table>
      ${
        !extras?.showAdminMeta && extras?.submittedAt
          ? `<p style="margin:12px 0 0 0; font-size:11px; color:${theme.mailTextMuted};">Submitted at: ${esc(extras.submittedAt)}</p>`
          : ''
      }
    </div>`;
}

function buildSpecialRequestEmailShell(params: {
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
    mailSupportBg,
  } = theme;

  const logoMailUrl = resolveBookingMailLogoUrl(params.config);
  const supportPhone =
    params.config.get<string>('SUPPORT_PHONE') ||
    params.config.get<string>('SUPPORT_PHONE_NO') ||
    '';

  const supportBlock = supportPhone
    ? `<div style="background:${mailSupportBg}; border-left:4px solid ${mailOrange}; border-radius:0 8px 8px 0; padding:14px 16px; margin:0 0 18px 0;">
        <table role="presentation" style="width:100%; border-collapse:collapse;">
          <tr>
            <td style="font-size:13px; color:${mailTextDark}; line-height:1.45;">
              <strong style="font-weight:700;">Questions about your stay?</strong><br/>
              <span style="font-size:12px; color:${mailTextMuted};">For early check-in, amenities, or special requests</span>
            </td>
            <td style="text-align:right; vertical-align:middle; color:${mailOrange}; font-size:13px; font-weight:700; white-space:nowrap;">${esc(supportPhone)}</td>
          </tr>
        </table>
      </div>`
    : '';

  return `
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(params.titleMain)}</title>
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
              <span style="color:${mailOrange}; font-size:12px; line-height:0; vertical-align:middle;">●</span> ${esc(params.statusLabel)}
            </td>
          </tr>
        </table>

        <p style="margin:0 0 6px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">${esc(params.topKicker)}</p>
        <h1 style="margin:0; font-size:36px; line-height:1.08; font-weight:700; color:${mailTextDark}; letter-spacing:-0.03em;">
          ${params.titleMain}<br/><span style="color:${mailOrange}; font-style:italic; font-weight:700;">${esc(params.titleAccent)}</span>
        </h1>
        <p style="margin:14px 0 20px 0; font-size:13px; color:${mailTextMuted}; line-height:1.55; font-weight:400;">
          ${params.introHtml}
        </p>

        ${params.bodySectionsHtml}

        ${supportBlock}

        <p style="margin:16px 0 0 0; font-size:10px; line-height:1.5; color:${mailTextMuted}; text-align:center;">
          ${esc(params.footerNote || 'Please review your submission below. Our team will confirm your special requests before your stay.')}
        </p>
      </div>
    </div>
  </body>
</html>`;
}

function buildBookingDetailsSectionsHtml(bookingDetail: any): string {
  const theme = BOOKING_EMAIL_THEME;
  const { mailLabel } = theme;
  const bookingCode = String(
    bookingDetail?.bookingCode || bookingDetail?.bookingId || '—',
  );

  return `
    ${buildBookingCheckInOutBarHtml(bookingDetail, theme)}
    ${buildBookingCodeBarHtml(bookingCode, theme)}
    <p style="margin:0 0 8px 0; font-size:9px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase;">Your accommodation</p>
    ${buildBookingAccommodationBlocksHtml(bookingDetail, theme)}
    ${buildBookingPaymentSummaryHtml(bookingDetail, theme)}
  `;
}

/** NORMAL update request — subject + message (account “Create New Request” form). */
function buildGuestUpdateRequestFormHtml(
  bookingRequest: BookingRequest,
  extras?: { submittedAt?: string; showAdminMeta?: boolean },
): string {
  const esc = escBookingMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const { mailBorder, mailSupportBg } = theme;

  const subject = bookingRequest.bookingRequestSubject?.trim() || '—';
  const message = bookingRequest.bookingRequestMessage?.trim() || '—';

  const adminMetaHtml = extras?.showAdminMeta
    ? `
      ${buildEmailLabelValueRow('Request #', `#${bookingRequest.bookingRequestId}`, theme)}
      ${buildEmailLabelValueRow('Status', String(bookingRequest.bookingRequestStatus), theme)}
      ${buildEmailLabelValueRow('Submitted at', extras?.submittedAt || '—', theme)}
    `
    : '';

  return `
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:16px 18px; margin:0 0 18px 0; background:${mailSupportBg};">
      <p style="margin:0 0 12px 0; font-size:9px; letter-spacing:0.14em; color:${theme.mailLabel}; text-transform:uppercase;">Your request</p>
      ${adminMetaHtml}
      ${buildEmailLabelValueRow('Subject', subject, theme)}
      ${buildEmailLabelValueRow('Message', message, theme)}
      ${
        !extras?.showAdminMeta && extras?.submittedAt
          ? `<p style="margin:12px 0 0 0; font-size:11px; color:${theme.mailTextMuted};">Submitted at: ${esc(extras.submittedAt)}</p>`
          : ''
      }
    </div>`;
}

function isNormalBookingRequest(bookingRequest: BookingRequest): boolean {
  return (
    String(bookingRequest.bookingRequestType ?? '').toUpperCase() === 'NORMAL'
  );
}

/**
 * Guest receipt — booking details + update request (subject / message).
 */
export function buildGuestUpdateClientEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guest: Guest | null,
  bookingRequest: BookingRequest,
  extras?: { submittedAt?: string },
): string {
  const esc = escBookingMailHtml;
  const firstName = esc(
    [guest?.profile?.firstName, guest?.profile?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Guest',
  );

  const bodySectionsHtml = `
    ${buildBookingDetailsSectionsHtml(bookingDetail)}
    ${buildGuestUpdateRequestFormHtml(bookingRequest, {
      ...extras,
      showAdminMeta: false,
    })}
  `;

  return buildSpecialRequestEmailShell({
    config,
    statusLabel: 'Request received',
    topKicker: 'Booking request',
    titleMain: 'We have received',
    titleAccent: 'your request.',
    introHtml: `Hello ${firstName}, thank you for contacting us about your reservation. Below are your booking details and the request you submitted.`,
    bodySectionsHtml,
    footerNote:
      'This email confirms we received your request. Our team will review it and follow up if needed.',
  });
}

/** Admin notification — guest info + booking + update request. */
export function buildGuestUpdateAdminEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guest: Guest | null,
  bookingRequest: BookingRequest,
  extras?: { guestEmail?: string; submittedAt?: string },
): string {
  const esc = escBookingMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const { mailBorder, mailBgPage, mailTextDark } = theme;

  const guestName = esc(
    [guest?.profile?.firstName, guest?.profile?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Guest',
  );
  const guestEmail = esc(extras?.guestEmail || guest?.email || '—');
  const bookingCode = esc(
    bookingDetail?.bookingCode || bookingRequest.bookingId || '—',
  );

  const guestInfoHtml = `
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgPage};">
      ${buildEmailLabelValueRow('Guest name', guestName, theme)}
      ${buildEmailLabelValueRow('Guest email', guestEmail, theme)}
      ${buildEmailLabelValueRow('Booking code', bookingCode, theme)}
    </div>
  `;

  const bodySectionsHtml = `
    ${guestInfoHtml}
    ${buildBookingDetailsSectionsHtml(bookingDetail)}
    ${buildGuestUpdateRequestFormHtml(bookingRequest, {
      ...extras,
      showAdminMeta: true,
    })}
  `;

  return buildSpecialRequestEmailShell({
    config,
    statusLabel: 'New guest request',
    topKicker: 'Admin notification',
    titleMain: 'New booking request',
    titleAccent: bookingCode,
    introHtml: `A guest submitted an update request for booking <strong style="color:${mailTextDark};">${bookingCode}</strong>. Details are below.`,
    bodySectionsHtml,
  });
}

export { isNormalBookingRequest };

/**
 * Guest acknowledgement — same booking layout as confirmation email + cart-form special requests.
 */
export function buildSpecialRequestClientEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guest: Guest | null,
  bookingRequest: BookingRequest,
  extras?: {
    memorableStayRequest?: string;
    estimatedArrivalTimeText?: string;
    submittedAt?: string;
  },
): string {
  const esc = escBookingMailHtml;
  const firstName = esc(
    [guest?.profile?.firstName, guest?.profile?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Guest',
  );

  const bodySectionsHtml = `
    ${buildBookingDetailsSectionsHtml(bookingDetail)}
    ${buildSpecialRequestCartFormHtml(bookingRequest, {
      ...extras,
      showAdminMeta: false,
    })}
  `;

  return buildSpecialRequestEmailShell({
    config,
    statusLabel: 'Request received',
    topKicker: 'Special request',
    titleMain: 'We have received',
    titleAccent: 'your special request.',
    introHtml: `Hello ${firstName}, thank you for submitting special requests for your reservation. Below are your booking details and the preferences you shared — the same information shown in the booking form.`,
    bodySectionsHtml,
  });
}

/** Admin notification — guest info + full booking + cart-form special requests. */
export function buildSpecialRequestAdminEmailHtml(
  config: ConfigService,
  bookingDetail: any,
  guest: Guest | null,
  bookingRequest: BookingRequest,
  extras?: {
    guestEmail?: string;
    memorableStayRequest?: string;
    estimatedArrivalTimeText?: string;
    submittedAt?: string;
  },
): string {
  const esc = escBookingMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const { mailBorder, mailBgPage, mailTextDark, mailTextMuted } = theme;

  const guestName = esc(
    [guest?.profile?.firstName, guest?.profile?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Guest',
  );
  const guestEmail = esc(extras?.guestEmail || guest?.email || '—');
  const bookingCode = esc(
    bookingDetail?.bookingCode || bookingRequest.bookingId || '—',
  );

  const guestInfoHtml = `
    <div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgPage};">
      ${buildEmailLabelValueRow('Guest name', guestName, theme)}
      ${buildEmailLabelValueRow('Guest email', guestEmail, theme)}
      ${buildEmailLabelValueRow('Booking code', bookingCode, theme)}
    </div>
  `;

  const bodySectionsHtml = `
    ${guestInfoHtml}
    ${buildBookingDetailsSectionsHtml(bookingDetail)}
    ${buildSpecialRequestCartFormHtml(bookingRequest, {
      ...extras,
      showAdminMeta: true,
    })}
  `;

  return buildSpecialRequestEmailShell({
    config,
    statusLabel: 'New special request',
    topKicker: 'Admin notification',
    titleMain: 'New special request',
    titleAccent: bookingCode,
    introHtml: `A guest submitted special requests for booking <strong style="color:${mailTextDark};">${bookingCode}</strong>. Booking and request details are below (same layout as booking confirmation).`,
    bodySectionsHtml,
  });
}
