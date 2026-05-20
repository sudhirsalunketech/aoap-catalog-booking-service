/**
 * Guest "Thank You" email after front-desk check-out.
 * Layout aligned with post-stay thank-you mockup; uses AOAP general client template wrapper.
 */
import { ConfigService } from '@nestjs/config';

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

  const mailOrange = '#F59E0B';
  const mailBorder = '#E5E7EB';
  const mailBgPage = '#F9FAFB';
  const mailBgCard = '#FFFFFF';
  const mailMemoriesBg = '#F3F4F6';
  const mailFont =
    "'Poppins', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const mailFontScript =
    "'Dancing Script', 'Brush Script MT', 'Segoe Script', cursive";
  const mailTextDark = '#111827';
  const mailTextMuted = '#6b7280';
  const mailLabel = '#9ca3af';
  const starActive = '#F59E0B';
  const starMuted = '#D1D5DB';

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

  const instagramBtnIcon = `<img src="${esc(instagramIconUrl)}" alt="" width="18" height="18" style="display:block; width:18px; height:18px; border:0;" />`;

  return `
<link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
<div style="max-width:700px; margin:20px auto; background-color:${mailBgCard}; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.04); font-family:${mailFont}; line-height:1.6; color:${mailTextDark};">

  <div style="padding:0; line-height:0;">
    <img src="${esc(thankYouHeroUrl)}" alt="Thank you for visiting America's Outdoor Adventure Park" width="700" style="display:block; width:100%; max-width:700px; height:auto; border:0;" />
  </div>

  <div style="padding:28px 30px 24px;">
    <p style="margin:0 0 14px 0; font-size:15px; color:${mailTextDark}; line-height:1.55;">
      Hello <strong>${esc(firstName)}</strong>,
    </p>
    <p style="margin:0 0 24px 0; font-size:15px; color:${mailTextMuted}; line-height:1.55;">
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
              share your photos and tag us on Instagram ${esc(instagramLabel)} to get featured.
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="border-radius:8px; background:${mailOrange};">
                  <a href="${esc(instagramUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background:${mailOrange}; color:#ffffff; text-decoration:none; font-family:${mailFont}; font-size:12px; font-weight:700; letter-spacing:0.02em; padding:11px 18px 11px 14px; border-radius:8px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="vertical-align:middle; padding-right:8px; line-height:0;">${instagramBtnIcon}</td>
                        <td style="vertical-align:middle; font-family:${mailFont}; font-size:12px; font-weight:700; color:#ffffff; white-space:nowrap;">Follow us on Instagram</td>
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

    <div style="text-align:center; padding:8px 0 28px 0;">
      <p style="margin:0 0 10px 0; font-family:${mailFont}; font-size:10px; letter-spacing:0.14em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Share your experience</p>
      <p style="margin:0 0 8px 0; font-family:${mailFont}; font-size:22px; font-weight:700; color:${mailTextDark}; line-height:1.25;">How was your adventure?</p>
      <p style="margin:0 0 18px 0; font-family:${mailFont}; font-size:14px; color:${mailTextMuted}; font-weight:400; line-height:1.45;">Your feedback helps us make every stay better.</p>
      <p style="margin:0 0 14px 0; line-height:1; text-align:center;">${starRow}</p>
      <p style="margin:0;">
        <a href="${esc(reviewLink)}" target="_blank" rel="noopener noreferrer" style="font-family:${mailFont}; font-size:14px; font-weight:600; color:${mailOrange}; text-decoration:none;">
          Write a detailed review <span style="color:${mailOrange}; font-size:16px; line-height:1;">→</span>
        </a>
      </p>
    </div>

    <div style="border-top:1px solid ${mailBorder}; margin:0 0 24px 0;"></div>

    <div style="text-align:center; padding-bottom:8px;">
      <p style="margin:0 0 10px 0; font-family:${mailFontScript}; font-size:34px; font-weight:700; color:${mailOrange}; line-height:1.15;">See you again soon!</p>
      <p style="margin:0; font-family:${mailFont}; font-size:13px; color:${mailTextMuted}; font-weight:400;">— Team America's Outdoor Adventure Park</p>
    </div>
  </div>

</div>`;
}
