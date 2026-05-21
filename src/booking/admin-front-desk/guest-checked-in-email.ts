/**
 * Guest "Checked In Successfully" email for front-desk check-in.
 * Layout aligned with booking confirmation / payment emails and the check-in mockup.
 */
import { ConfigService } from '@nestjs/config';

function escMailHtml(v: string): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shortUnitLabelForEmail(unit: any): string {
  const code = String(unit?.unit?.unitCode || '').trim();
  const name = String(unit?.unit?.name || '').trim();
  const raw = code || name;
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
      '42152 OK-127, Jay, OK 74346',
  );
}

function formatCheckInActionTime(at?: Date | string): string {
  const d = at ? new Date(at) : new Date();
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatGuestBreakdown(unit: any): string {
  const attr = unit?.attribute ?? {};
  const adultsCount = Math.max(0, Number(attr.adult ?? unit?.guestsCount ?? 0));
  const childrenCount = Math.max(0, Number(attr.child ?? 0));
  const petsCount = Math.max(0, Number(attr.pet ?? 0));
  return `${adultsCount} Adult - ${childrenCount} Child - ${petsCount} Pet`;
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
  checkedInActionAt?: Date | string,
): string {
  const esc = escMailHtml;

  const mailOrange = '#F59E0B';
  const mailBorder = '#E5E7EB';
  const mailBgPage = '#F9FAFB';
  const mailBgCard = '#FFFFFF';
  const mailTableHeaderBg = '#FEF3C7';
  const mailSupportBg = '#FFFBEB';
  const mailFont =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const mailTextDark = '#1f2937';
  const mailTextMuted = '#6b7280';
  const mailLabel = '#9ca3af';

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
  const checkedInActionTime = formatCheckInActionTime(checkedInActionAt);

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
            const unitLine = us
              .map((u) => `UNIT ${shortUnitLabelForEmail(u)}`)
              .join(' + ');
            const groupGuests = us.reduce(
              (sum, u) =>
                sum +
                Math.max(1, Number(u?.guestsCount || 1)) *
                  Math.max(1, Number(u?.quantity || 1)),
              0,
            );
            const groupRooms = us.reduce(
              (sum, u) => sum + Math.max(1, Number(u?.quantity || 1)),
              0,
            );
            const roomType = resolveRoomTypeLabel(u0);
            const unitDetailRows = us
              .map((u) => {
                const unitLabel = shortUnitLabelForEmail(u);
                const breakdown = formatGuestBreakdown(u);
                const lockCode = String(u?.lockCode || '').trim() || '—';
                return `<tr>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextDark}; font-weight:600;">UNIT ${esc(unitLabel)}</td>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextMuted};">${esc(breakdown)}</td>
                      <td style="padding:8px 10px; border-top:1px solid ${mailBorder}; font-size:12px; color:${mailTextDark}; font-weight:700; text-align:right;">${esc(lockCode)}</td>
                    </tr>`;
              })
              .join('');

            return `<div style="border:1px solid ${mailBorder}; border-radius:8px; padding:14px 16px; margin-bottom:16px; background:${mailBgCard};">
                  <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:10px;">
                    <tr>
                      <td style="width:88px; vertical-align:top; padding-right:4px;"><img src="${esc(img)}" alt="" style="width:76px; height:54px; object-fit:cover; border:1px solid ${mailBorder}; border-radius:6px; display:block;" /></td>
                      <td style="vertical-align:top; padding-left:6px;">
                        <p style="margin:0; font-size:18px; font-weight:700; color:${mailTextDark}; line-height:1.15; letter-spacing:-0.02em;">${esc(title)}</p>
                        <p style="margin:4px 0 0 0; font-size:11px; color:${mailTextMuted}; line-height:1.45;">${esc(addr)}</p>
                        <p style="margin:6px 0 0 0; font-size:11px; font-weight:700; color:${mailOrange}; text-transform:uppercase; letter-spacing:0.08em;">${esc(unitLine)}</p>
                      </td>
                    </tr>
                  </table>
                  <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden; margin-bottom:10px;">
                    <tr>
                      <td style="width:50%; border-right:1px solid ${mailBorder}; padding:10px 12px; background:${mailBgPage};">
                        <p style="margin:0; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Guests</p>
                        <p style="margin:4px 0 0 0; font-size:14px; font-weight:700; color:${mailTextDark};">${groupGuests}</p>
                      </td>
                      <td style="width:50%; padding:10px 12px; background:${mailBgPage};">
                        <p style="margin:0; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Rooms</p>
                        <p style="margin:4px 0 0 0; font-size:14px; font-weight:700; color:${mailTextDark};">${groupRooms} ${esc(roomType)}</p>
                      </td>
                    </tr>
                  </table>
                  <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid ${mailBorder}; border-radius:8px; overflow:hidden;">
                    <tr>
                      <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Unit No.</td>
                      <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase;">Breakdown</td>
                      <td style="padding:8px 10px; background:${mailTableHeaderBg}; font-size:9px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; text-align:right;">Lock Code</td>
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
          <td style="width:36px; padding:8px 10px 8px 0; vertical-align:top;">
            <img src="${esc(icon)}" alt="" width="24" height="24" style="display:block; width:24px; height:24px; border:0;" />
          </td>
          <td style="padding:8px 0; font-size:13px; color:${mailTextDark}; line-height:1.45; vertical-align:top;">${esc(text)}</td>
        </tr>`,
    )
    .join('');

  return `
<div style="max-width:700px; margin:20px auto; background-color:${mailBgCard}; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:${mailFont}; line-height:1.6; color:${mailTextDark};">

  <div style="background-color:${mailOrange}; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Checked In Successfully</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.95;">
      Welcome to <em>America's Outdoor Adventure Park</em>
    </p>
  </div>

  <div style="padding:30px;">
    <p style="margin:0 0 12px 0; font-size:15px; color:${mailTextMuted}; text-align:center; line-height:1.55;">
      Hello <strong style="color:${mailTextDark};">${esc(firstName)}</strong>, you have been checked in successfully.
      We are thrilled to have you with us — your cabin is ready and we look forward to making your stay unforgettable.
    </p>

    <p style="margin:0 0 16px 0; padding:12px 14px; background:${mailBgPage}; border:1px solid ${mailBorder}; border-radius:8px; font-size:13px; color:${mailTextMuted}; text-align:center; line-height:1.45;">
      <span style="font-size:10px; letter-spacing:0.1em; text-transform:uppercase; color:${mailLabel}; font-weight:700;">Check-in time</span><br/>
      <strong style="color:${mailTextDark}; font-size:14px;">${esc(checkedInActionTime)}</strong>
    </p>

    <p style="margin:0 0 8px 0; font-size:11px; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase; font-weight:700;">Your accommodation</p>
    ${accommodationBlocksHtml}

    <p style="margin:16px 0 8px 0; font-size:11px; letter-spacing:0.12em; color:${mailLabel}; text-transform:uppercase; font-weight:700;">During your stay</p>
    <table role="presentation" style="width:100%; border-collapse:collapse; margin-bottom:16px;">
      ${amenitiesHtml}
    </table>

    <div style="background:${mailSupportBg}; border-left:4px solid ${mailOrange}; border-radius:0 8px 8px 0; padding:14px 16px;">
      <table role="presentation" style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="vertical-align:middle; padding-right:12px;">
            <p style="margin:0 0 4px 0; font-size:11px; letter-spacing:0.1em; color:${mailLabel}; text-transform:uppercase; font-weight:700;">Need anything?</p>
            <p style="margin:0; font-size:13px; color:${mailTextMuted}; line-height:1.45;">
              Our guest support team is available throughout your stay for assistance.
            </p>
          </td>
          <td style="text-align:right; vertical-align:middle; white-space:nowrap;">
            <p style="margin:0; font-size:15px; font-weight:700; color:${mailOrange};">${esc(supportPhone)}</p>
          </td>
        </tr>
      </table>
    </div>

    <div style="margin-top:20px; padding-top:15px; border-top:1px solid ${mailBorder}; color:${mailTextMuted}; font-size:12px; text-align:center;">
      <p style="margin:0; font-style:italic;">
        This is an automated check-in confirmation from America's Outdoor Adventure Park.
      </p>
    </div>
  </div>

</div>`;
}
