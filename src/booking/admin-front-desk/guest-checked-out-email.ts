/**
 * Guest "Thank You" email after front-desk check-out.
 * Layout aligned with post-stay thank-you mockup; uses AOAP general client template wrapper.
 */
import { ConfigService } from '@nestjs/config';
import { BOOKING_EMAIL_THEME } from '../admin-booking/booking-email-shared';

function escMailHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Display handle for copy (e.g. @americasoutdooradventurepark) from INSTAGRAM_URL. */
function instagramLabelFromUrl(url: string): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '@americasoutdooradventurepark';
  if (raw.startsWith('@')) return raw;
  try {
    const path = new URL(raw).pathname.replace(/^\/+|\/+$/g, '');
    const handle = path.split('/').filter(Boolean)[0];
    if (handle) return `@${handle}`;
  } catch {
    /* fall through */
  }
  return raw;
}

export function buildGuestCheckedOutEmailHtml(
  config: ConfigService,
  guestFirstName: string,
  bookingCode?: string,
): string {
  const esc = escMailHtml;
  const theme = BOOKING_EMAIL_THEME;
  const {
    mailOrange,
    mailBorder,
    mailBgCard,
    mailFont,
    mailTextDark,
    mailTextMuted,
    mailLabel,
  } = theme;

  const mailFontScript =
    "'Dancing Script', 'Brush Script MT', 'Segoe Script', cursive";
  const mailMemoriesBg = '#F3F4F6';
  const starActive = mailOrange;
  const starMuted = '#D1D5DB';
  const mailSectionLabelSize = '10px';
  const mailBodySize = '14px';

  const imagesBase = String(
    config.get<string>('AOAP_IMAGES_PATH') ||
      'https://aoap-prod.s3.amazonaws.com/public/www/',
  )
    .trim()
    .replace(/\/?$/, '/');
  const emailAsset = (file: string) => `${imagesBase}${file}`;

  const posterImgUrl =
    config.get<string>('POSTER_EMAIL_IMAGE_URL') ||
    emailAsset('poster-img.png');
  /** Same asset as aoap-webportal/public/icons/sidebar-instagram.svg (host on S3 under AOAP_IMAGES_PATH). */
  const instagramIconUrl =
    config.get<string>('INSTAGRAM_ICON_EMAIL_URL') ||
    emailAsset('sidebar-instagram.svg');

  const thankYouHeroUrl =
    config.get<string>('THANK_YOU_EMAIL_IMAGE_URL') ||
    emailAsset('thank-you-full.png');

  const instagramUrl =
    config.get<string>('INSTAGRAM_URL') ||
    'https://www.instagram.com/americasoutdooradventurepark';
  const instagramLabel = instagramLabelFromUrl(instagramUrl);

  const webBaseUrl =
    config.get<string>('WEB_BASE_URL') ||
    config.get<string>('FRONTEND_URL') ||
    'https://www.aoapark.com';
  const base = String(webBaseUrl).replace(/\/$/, '');
  const reviewUrl =
    config.get<string>('REVIEW_URL') ||
    config.get<string>('GOOGLE_REVIEW_URL') ||
    `${base}/account`;

  const firstName =
    String(guestFirstName || '')
      .trim()
      .split(/\s+/)[0] || 'Guest';
  const bookingRef = String(bookingCode || '').trim();
  const reviewLink = bookingRef
    ? `${reviewUrl}${reviewUrl.includes('?') ? '&' : '?'}bookingCode=${encodeURIComponent(bookingRef)}`
    : reviewUrl;

  const starRow = [1, 2, 3, 4, 5]
    .map((i) =>
      i <= 3
        ? `<span style="color:${starActive}; font-size:26px; line-height:1;">★</span>`
        : `<span style="color:${starMuted}; font-size:26px; line-height:1;">★</span>`,
    )
    .join('<span style="display:inline-block; width:6px;"></span>');

  const instagramBtnIcon = `<img src="${esc(instagramIconUrl)}" alt="" width="16" height="16" style="display:block; width:16px; height:16px; border:0;" />`;

  return `
<div style="max-width:600px; width:100%; margin:0 auto; background-color:${mailBgCard}; font-family:${mailFont}; line-height:1.5; color:${mailTextDark}; -webkit-font-smoothing:antialiased;">

  <div style="padding:0; line-height:0;">
    <img src="${esc(thankYouHeroUrl)}" alt="Thank you for visiting America's Outdoor Adventure Park" width="600" style="display:block; width:100%; max-width:600px; height:auto; border:0;" />
  </div>

  <div style="padding:24px 24px 20px;">
    <p style="margin:0 0 12px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextDark}; line-height:1.5;">
      Hello <strong style="font-weight:600;">${esc(firstName)}</strong>,
    </p>
    <p style="margin:0 0 24px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextMuted}; line-height:1.55; text-align:center;">
      Thank you for choosing America's Outdoor Adventure Park. It was a pleasure hosting you,
      and we truly hope you created memories that will stay with you forever.
    </p>

    <div style="background:${mailMemoriesBg}; border-radius:12px; padding:22px 20px; margin-bottom:28px; border:1px solid ${mailBorder};">
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="width:148px; vertical-align:middle; padding-right:18px;">
            <img src="${esc(posterImgUrl)}" alt="Share your adventure memories" width="140" style="display:block; width:140px; max-width:100%; height:auto; border:0;" />
          </td>
          <td style="vertical-align:middle;">
            <p style="margin:0 0 8px 0; font-family:${mailFont}; font-size:17px; font-weight:700; color:${mailTextDark}; line-height:1.3;">We Love to see your memories</p>
            <p style="margin:0 0 14px 0; font-family:${mailFont}; font-size:13px; color:${mailTextMuted}; line-height:1.5; font-weight:400;">
              Share your photos and tag us on Instagram ${esc(instagramLabel)} to get featured.
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="border-radius:8px; background:${mailOrange};">
                  <a href="${esc(instagramUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background:${mailOrange}; color:#ffffff; text-decoration:none; font-family:${mailFont}; font-size:13px; font-weight:700; line-height:1.2; letter-spacing:0; padding:12px 20px 12px 16px; border-radius:8px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="vertical-align:middle; padding-right:8px; line-height:0;">${instagramBtnIcon}</td>
                        <td style="vertical-align:middle; font-family:${mailFont}; font-size:13px; font-weight:700; color:#ffffff; white-space:nowrap; line-height:1.2;">Follow us on Instagram</td>
                      </tr>
                    </table>
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>

    <div style="text-align:center; padding:4px 0 28px 0;">
      <p style="margin:0 0 10px 0; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Share your experience</p>
      <p style="margin:0 0 8px 0; font-family:${mailFont}; font-size:22px; font-weight:700; color:${mailTextDark}; line-height:1.25;">How was your adventure?</p>
      <p style="margin:0 0 18px 0; font-family:${mailFont}; font-size:${mailBodySize}; color:${mailTextMuted}; font-weight:400; line-height:1.45;">Your feedback helps us make every stay better.</p>
      <p style="margin:0 0 14px 0; line-height:1; text-align:center;">${starRow}</p>
      <p style="margin:0;">
        <a href="${esc(reviewLink)}" target="_blank" rel="noopener noreferrer" style="font-family:${mailFont}; font-size:${mailBodySize}; font-weight:600; color:${mailOrange}; text-decoration:none;">
          Write a detailed review <span style="color:${mailOrange}; font-size:16px; line-height:1;">→</span>
        </a>
      </p>
    </div>

    <div style="text-align:center; padding:8px 0 4px 0;">
      <p style="margin:0 0 10px 0; font-family:${mailFontScript}; font-size:36px; font-weight:700; color:${mailOrange}; line-height:1.1;">See you again soon!</p>
      <p style="margin:0; font-family:${mailFont}; font-size:13px; color:${mailTextMuted}; font-weight:400;">- Team Americas Outdoor Adventure Park</p>
    </div>
  </div>

</div>`;
}
