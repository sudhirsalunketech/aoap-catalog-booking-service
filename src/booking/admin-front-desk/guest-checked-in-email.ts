/**
 * Guest "Checked In Successfully" email for front-desk check-in.
 * Inner HTML for {{email_content}} inside EMAIL_GENERAL_BASIC_TEMPLATE.
 */
import { formatUnitCodeForDisplay } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import {
  resolveUnitGuestCounts,
  sortBookingUnitsForEmail,
  sumGuestHeadcountForUnits,
} from '../admin-booking/booking-email-shared';

function escMailHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
      '4282 Gist Rd., Jay, OK 74346',
  );
}

function formatGuestBreakdown(unit: any): string {
  const { adults, children, pets } = resolveUnitGuestCounts(unit);
  return `${adults} Adult - ${children} Child - ${pets} Pet`;
}

function resolveRoomTypeLabel(unit: any): string {
  const fromProduct = String(
    unit?.product?.subType ||
      unit?.product?.subtype ||
      unit?.product?.category ||
      '',
  ).trim();
  if (fromProduct) return fromProduct;
  return 'Classic';
}

export type CheckedInEmailUnit = {
  bookingUnitId?: string;
  guestsCount?: number;
  quantity?: number;
  lockCode?: string | null;
  attribute?: { adult?: number; child?: number; pet?: number } | null;
  policySnapshot?: Record<string, any> | null;
  product?: {
    name?: string;
    productId?: string | number;
    shortDescription?: string;
    description?: string;
    subType?: string;
    subtype?: string;
    category?: string;
  };
  unit?: { name?: string; unitCode?: string };
  productImages?: Array<{ url?: string; mediaUrl?: string }>;
};

export function buildGuestCheckedInEmailHtml(
  config: ConfigService,
  checkedInUnits: CheckedInEmailUnit[],
  guestFirstName: string,
  _checkedInActionAt?: Date | string,
): string {
  const esc = escMailHtml;

  const mailOrange = '#F5A039';
  const mailBorder = '#E5E7EB';
  const mailBgPage = '#F9FAFB';
  const mailBgCard = '#FFFFFF';
  const mailIconBg = '#FEEFD5';
  const mailSupportBg = '#FFFBEB';
  const mailFont =
    "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, Helvetica, sans-serif";
  const mailTextDark = '#494745';
  const mailTextMuted = '#6b7280';
  const mailLabel = '#9ca3af';
  const mailSectionLabelSize = '10px';
  const mailBodySize = '14px';
  const mailAmenityIconSize = 40;
  const mailAmenityIconImgSize = 24;

  const supportPhone =
    config.get<string>('SUPPORT_PHONE') ||
    config.get<string>('SUPPORT_PHONE_NO') ||
    '+1 (888) 660-4620';

  const imagesBase = String(
    config.get<string>('AOAP_IMAGES_PATH') ||
      'https://aoap-prod.s3.amazonaws.com/public/www/',
  )
    .trim()
    .replace(/\/?$/, '/');

  const emailIcon = (file: string) => `${imagesBase}${file}`;

  const firstName =
    String(guestFirstName || '')
      .trim()
      .split(/\s+/)[0] || 'Guest';

  const units = checkedInUnits.length ? checkedInUnits : [];

  const unitGroups: CheckedInEmailUnit[][] = [];
  const groupOrder: string[] = [];
  for (const unit of units) {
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
      ? `<p style="margin:0; font-size:13px; color:${mailTextMuted};">Your accommodation details will be available at the front desk.</p>`
      : unitGroups
          .map((us) => {
            const u0 = us[0];
            const title = String(u0?.product?.name || 'Your accommodation');
            const img = resolveUnitImageUrl(u0);
            const addr = resolveUnitAddressLine(u0);
            const sortedUnits = sortBookingUnitsForEmail(us);
            const unitLine = sortedUnits
              .map((u) => `UNIT ${formatUnitCodeForDisplay(u)}`)
              .join(' + ');
            const groupGuests = sumGuestHeadcountForUnits(sortedUnits);
            const groupRooms = us.reduce(
              (sum, u) => sum + Math.max(1, Number(u?.quantity || 1)),
              0,
            );
            const roomType = resolveRoomTypeLabel(u0);
            const unitDetailRows = sortedUnits
              .map((u) => {
                const unitLabel = formatUnitCodeForDisplay(u);
                const breakdown = formatGuestBreakdown(u);
                const lockCode = String(u?.lockCode || '').trim() || '—';
                return `<tr>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-family:${mailFont}; font-size:12px; color:${mailTextDark}; font-weight:600;">UNIT ${esc(unitLabel)}</td>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-family:${mailFont}; font-size:12px; font-weight:400; color:${mailTextMuted};">${esc(breakdown)}</td>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-family:${mailFont}; font-size:12px; color:${mailTextDark}; font-weight:700; text-align:right;">${esc(lockCode)}</td>
                    </tr>`;
              })
              .join('');

            return `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgCard};">
                  <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:10px;">
                    <tr>
                      <td style="width:88px; vertical-align:top; padding-right:4px;"><img src="${esc(img)}" alt="" style="width:76px; height:54px; object-fit:cover; border:1px solid ${mailBorder}; border-radius:6px; display:block;" /></td>
                      <td style="vertical-align:top; padding-left:6px;">
                        <p style="margin:0; font-family:${mailFont}; font-size:18px; font-weight:700; color:${mailTextDark}; line-height:1.15; letter-spacing:-0.02em;">${esc(title)}</p>
                        <p style="margin:4px 0 0 0; font-family:${mailFont}; font-size:12px; font-weight:400; color:${mailTextMuted}; line-height:1.45;">${esc(addr)}</p>
                        <p style="margin:2px 0 0 0; font-family:${mailFont}; font-size:12px; font-weight:400; color:${mailTextMuted}; line-height:1.45;">America's Outdoor Adventure Park</p>
                        <p style="margin:6px 0 0 0; font-family:${mailFont}; font-size:11px; font-weight:700; color:${mailOrange}; text-transform:uppercase; letter-spacing:0.08em;">${esc(unitLine)}</p>
                      </td>
                    </tr>
                  </table>
                  <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden; margin-bottom:10px;">
                    <tr>
                      <td style="width:50%; border-right:1px solid ${mailBorder}; padding:10px 12px; background:${mailBgPage};">
                        <p style="margin:0; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Guests</p>
                        <p style="margin:4px 0 0 0; font-family:${mailFont}; font-size:14px; font-weight:700; color:${mailTextDark};">${groupGuests}</p>
                      </td>
                      <td style="width:50%; padding:10px 12px; background:${mailBgPage};">
                        <p style="margin:0; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Rooms</p>
                        <p style="margin:4px 0 0 0; font-family:${mailFont}; font-size:14px; font-weight:700; color:${mailTextDark};">${groupRooms} ${esc(roomType)}</p>
                      </td>
                    </tr>
                  </table>
                  <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden;">
                    <tr>
                      <td style="padding:8px 10px; background:${mailBgPage}; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Unit No.</td>
                      <td style="padding:8px 10px; background:${mailBgPage}; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Breakdown</td>
                      <td style="padding:8px 10px; background:${mailBgPage}; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:600; text-align:right;">Lock Code</td>
                    </tr>
                    ${unitDetailRows}
                  </table>
                </div>`;
          })
          .join('');

  const stayAmenities: { icon: string; text: string }[] = [
    {
      icon: emailIcon('activity.png'),
      text: 'Adventure activities and experiences can be scheduled anytime by contacting our guest support team.',
    },
    {
      icon: emailIcon('food.png'),
      text: 'Complimentary breakfast, lunch, and dinner will be served during your stay.',
    },
    {
      icon: emailIcon('wifi.png'),
      text: 'High-speed Wi-Fi is available throughout the property for all guests.',
    },
    {
      icon: emailIcon('bonefire.png'),
      text: 'Campfire zones and outdoor seating areas remain open until 12:00 PM.',
    },
    {
      icon: emailIcon('housekeeping.png'),
      text: 'Daily housekeeping service is available upon request.',
    },
    {
      icon: emailIcon('refreshments.png'),
      text: 'Refreshment stations and relaxation areas are accessible across the property.',
    },
  ];

  const amenitiesHtml = stayAmenities
    .map(
      ({ icon, text }) =>
        `<tr>
          <td style="width:${mailAmenityIconSize + 16}px; padding:12px 16px 12px 0; vertical-align:middle;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td width="${mailAmenityIconSize}" height="${mailAmenityIconSize}" align="center" valign="middle" style="width:${mailAmenityIconSize}px; height:${mailAmenityIconSize}px; border-radius:50%; background:${mailIconBg};">
                  <img src="${esc(icon)}" alt="" width="${mailAmenityIconImgSize}" height="${mailAmenityIconImgSize}" style="display:block; width:${mailAmenityIconImgSize}px; height:${mailAmenityIconImgSize}px; border:0; margin:0 auto;" />
                </td>
              </tr>
            </table>
          </td>
          <td style="padding:12px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextDark}; line-height:1.5; vertical-align:middle;">${esc(text)}</td>
        </tr>`,
    )
    .join('');

  return `
<div style="max-width:600px; width:100%; margin:0 auto; font-family:${mailFont}; line-height:1.5; color:${mailTextDark}; -webkit-font-smoothing:antialiased;">

  <p style="margin:0 0 10px 0; text-align:center; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.16em; color:${mailOrange}; text-transform:uppercase; font-weight:600;">Checked in successfully</p>
  <h1 style="margin:0 0 16px 0; text-align:center; font-family:${mailFont}; font-size:34px; line-height:1.12; font-weight:700; color:${mailTextDark}; letter-spacing:-0.02em;">
    Welcome to<br/><span style="color:${mailOrange}; font-style:italic; font-weight:700;">Americas Outdoor Adventure Park</span>
  </h1>

  <p style="margin:0 0 10px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextDark}; line-height:1.5;">
    Hello <strong style="font-weight:600;">${esc(firstName)}</strong>,
  </p>
  <p style="margin:0 0 10px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextMuted}; line-height:1.5;">
    You're officially checked in at America's Outdoor Adventure Park. Your cabin is ready, your stay has begun,
    and it's time to relax, explore, and make unforgettable memories.
  </p>
  <p style="margin:0 0 22px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:400; color:${mailTextDark}; line-height:1.5;">
    Here's everything you may need during your stay.
  </p>

  <p style="margin:0 0 10px 0; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">Your accommodation</p>
  ${accommodationBlocksHtml}

  <p style="margin:20px 0 12px 0; font-family:${mailFont}; font-size:${mailSectionLabelSize}; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase; font-weight:600;">During your stay</p>
  <table role="presentation" style="width:100%; max-width:600px; border-collapse:collapse; margin-bottom:20px;">
    ${amenitiesHtml}
  </table>

  <div style="background:${mailSupportBg}; border-left:4px solid ${mailOrange}; border-radius:0 8px 8px 0; padding:14px 16px; margin-bottom:8px;">
    <table role="presentation" style="width:100%; border-collapse:collapse;">
      <tr>
        <td style="vertical-align:middle; padding-right:12px;">
          <p style="margin:0 0 4px 0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:700; color:${mailTextDark}; line-height:1.5;">Need anything?</p>
          <p style="margin:0; font-family:${mailFont}; font-size:13px; font-weight:400; color:${mailTextMuted}; line-height:1.5;">
            Our guest support team is available throughout your stay for assistance.
          </p>
        </td>
        <td style="text-align:right; vertical-align:middle; white-space:nowrap;">
          <p style="margin:0; font-family:${mailFont}; font-size:${mailBodySize}; font-weight:700; color:${mailOrange};">${esc(supportPhone)}</p>
        </td>
      </tr>
    </table>
  </div>

</div>`;
}
