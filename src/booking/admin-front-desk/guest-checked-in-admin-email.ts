/**
 * Admin notification when a guest is checked in via front desk.
 */
import { PaymentStatusEnum } from '@aoap/aoap-data-layer';
import { ConfigService } from '@nestjs/config';
import { CheckedInEmailUnit } from './guest-checked-in-email';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shortUnitLabel(unit: CheckedInEmailUnit): string {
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

function formatGuestBreakdown(unit: CheckedInEmailUnit): string {
  const attr = unit?.attribute ?? {};
  const adultsCount = Math.max(0, Number(attr.adult ?? unit?.guestsCount ?? 0));
  const childrenCount = Math.max(0, Number(attr.child ?? 0));
  const petsCount = Math.max(0, Number(attr.pet ?? 0));
  return `${adultsCount} Adult · ${childrenCount} Child · ${petsCount} Pet`;
}

function money(amount: number, currency: string): string {
  const n = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
    }).format(n);
  } catch {
    return `${currency || 'USD'} ${n.toFixed(2)}`;
  }
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export type CheckedInAdminBookingDetail = {
  bookingId?: string;
  bookingCode?: string;
  status?: string;
  checkInDate?: string | Date | null;
  checkOutDate?: string | Date | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  totalAmount?: number;
  totalGuests?: number;
  pricing?: { totalAmount?: number; currency?: string } | null;
  payments?: Array<{
    amount?: number;
    currency?: string;
    status?: string;
    paymentMethod?: string;
    transactionId?: string | null;
    paidAt?: Date | string;
    createdAt?: Date | string;
  }> | null;
  guest?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    mobile?: string;
  } | null;
};

export function buildGuestCheckedInAdminEmailHtml(
  config: ConfigService,
  bookingDetail: CheckedInAdminBookingDetail,
  checkedInUnits: CheckedInEmailUnit[],
  checkedInByStaffName?: string,
  checkedInActionAt?: Date | string,
): string {
  const mailOrange = '#F59E0B';
  const mailBorder = '#E5E7EB';
  const mailFont =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const mailTextDark = '#1f2937';
  const mailTextMuted = '#6b7280';

  const guest = bookingDetail.guest ?? {};
  const guestName =
    [guest.firstName, guest.lastName].filter(Boolean).join(' ').trim() ||
    String(guest.email || '').split('@')[0] ||
    'Guest';
  const guestEmail = String(guest.email || '').trim() || '—';
  const guestPhone = String(guest.phone || guest.mobile || '').trim() || '—';

  const bookingCode = String(
    bookingDetail.bookingCode || bookingDetail.bookingId || '',
  );
  const currency =
    bookingDetail.pricing?.currency ||
    bookingDetail.payments?.[0]?.currency ||
    'USD';
  const totalAmount = Number(
    bookingDetail.totalAmount ?? bookingDetail.pricing?.totalAmount ?? 0,
  );
  const paidAmount = (bookingDetail.payments ?? [])
    .filter((p) => p.status === PaymentStatusEnum.COMPLETED)
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingAmount = Math.max(totalAmount - paidAmount, 0);

  const checkInLabel = [
    formatDate(bookingDetail.checkInDate),
    bookingDetail.checkInTime ? `from ${bookingDetail.checkInTime}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const checkOutLabel = [
    formatDate(bookingDetail.checkOutDate),
    bookingDetail.checkOutTime ? `by ${bookingDetail.checkOutTime}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const actionAt = checkedInActionAt ? new Date(checkedInActionAt) : new Date();
  const checkedInActionTime = formatDateTime(
    Number.isNaN(actionAt.getTime()) ? new Date() : actionAt,
  );
  const staffName = String(checkedInByStaffName || '').trim();
  const staffDisplay =
    staffName && staffName.toLowerCase() !== 'system'
      ? staffName
      : 'Front desk staff (not recorded)';
  const hasStaff = Boolean(staffName) && staffName.toLowerCase() !== 'system';
  const introText = hasStaff
    ? `A guest was checked in at the front desk by <strong style="color:${mailTextDark};">${esc(staffName)}</strong> on <strong style="color:${mailTextDark};">${esc(checkedInActionTime)}</strong>. Review booking, unit, and payment details below.`
    : `A guest was checked in at the front desk on <strong style="color:${mailTextDark};">${esc(checkedInActionTime)}</strong>. Review booking, unit, and payment details below.`;

  const labelCell = `padding:15px; border:1px solid ${mailBorder}; vertical-align:top; background-color:#f8f9fa; font-weight:bold; color:#495057; width:250px;`;
  const valueCell = `padding:15px; border:1px solid ${mailBorder}; vertical-align:top; background-color:#ffffff; color:#212529;`;

  const unitRows = checkedInUnits
    .map((u) => {
      const unitLabel = shortUnitLabel(u);
      const productName = String(u?.product?.name || 'Accommodation').trim();
      const lockCode = String(u?.lockCode || '').trim() || '—';
      return `<tr>
        <td style="${labelCell}">Unit ${esc(unitLabel)}</td>
        <td style="${valueCell}">
          <strong>${esc(productName)}</strong><br/>
          <span style="font-size:13px; color:${mailTextMuted};">${esc(formatGuestBreakdown(u))}</span><br/>
          <span style="font-size:13px;">Lock code: <strong>${esc(lockCode)}</strong></span>
        </td>
      </tr>`;
    })
    .join('');

  const payments = bookingDetail.payments ?? [];
  const paymentHistoryRows =
    payments.length > 0
      ? payments
          .map((p) => {
            const paidAt = formatDateTime(p.paidAt || p.createdAt);
            return `<tr>
        <td style="${labelCell}">${esc(paidAt)}</td>
        <td style="${valueCell}">
          <strong>${esc(money(Number(p.amount || 0), String(p.currency || currency)))}</strong>
          · ${esc(String(p.paymentMethod || '—'))} · ${esc(String(p.status || '—'))}
        </td>
      </tr>`;
          })
          .join('')
      : `<tr>
        <td style="${labelCell}">Payments</td>
        <td style="${valueCell}">No payment records on file.</td>
      </tr>`;

  return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:${mailFont}; line-height:1.6; color:#333;">

  <div style="background-color:${mailOrange}; color:#ffffff; padding:30px 20px; text-align:center;">
    <h2 style="margin:0; font-size:24px; font-weight:600;">Guest Checked In — Front Desk</h2>
    <p style="margin:10px 0 0 0; font-size:14px; opacity:0.95;">
      <strong>${esc(guestName)}</strong> · Booking <strong>${esc(bookingCode)}</strong>
    </p>
  </div>

  <div style="padding:30px;">
    <p style="margin:0 0 16px 0; font-size:15px; color:${mailTextMuted}; line-height:1.55;">
      ${introText}
    </p>

    <table style="width:100%; border-collapse:collapse; margin:0;">
      <tr>
        <td style="${labelCell}">Checked in by</td>
        <td style="${valueCell}"><strong>${esc(staffDisplay)}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Check-in action time</td>
        <td style="${valueCell}"><strong>${esc(checkedInActionTime)}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Guest</td>
        <td style="${valueCell}"><strong>${esc(guestName)}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Email</td>
        <td style="${valueCell}"><a href="mailto:${esc(guestEmail)}" style="color:${mailOrange}; text-decoration:none;">${esc(guestEmail)}</a></td>
      </tr>
      <tr>
        <td style="${labelCell}">Phone</td>
        <td style="${valueCell}">${guestPhone !== '—' ? `<a href="tel:${esc(guestPhone)}" style="color:${mailOrange}; text-decoration:none;">${esc(guestPhone)}</a>` : '—'}</td>
      </tr>
      <tr>
        <td style="${labelCell}">Booking code</td>
        <td style="${valueCell}"><strong>${esc(bookingCode)}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Status</td>
        <td style="${valueCell}">${esc(bookingDetail.status || 'CHECKED_IN')}</td>
      </tr>
      <tr>
        <td style="${labelCell}">Stay check-in</td>
        <td style="${valueCell}">${esc(checkInLabel)}</td>
      </tr>
      <tr>
        <td style="${labelCell}">Stay check-out</td>
        <td style="${valueCell}">${esc(checkOutLabel)}</td>
      </tr>
      <tr>
        <td style="${labelCell}">Total guests</td>
        <td style="${valueCell}">${esc(String(bookingDetail.totalGuests ?? '—'))}</td>
      </tr>
      <tr>
        <td style="${labelCell}">Units checked in now</td>
        <td style="${valueCell}"><strong style="color:${mailOrange};">${checkedInUnits.length}</strong></td>
      </tr>
      ${unitRows}
      <tr>
        <td style="${labelCell}">Booking total</td>
        <td style="${valueCell}"><strong>${esc(money(totalAmount, currency))}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Paid</td>
        <td style="${valueCell}"><strong style="color:#10B981;">${esc(money(paidAmount, currency))}</strong></td>
      </tr>
      <tr>
        <td style="${labelCell}">Balance due</td>
        <td style="${valueCell}"><strong style="color:${pendingAmount > 0 ? mailOrange : mailTextDark};">${esc(money(pendingAmount, currency))}</strong></td>
      </tr>
      ${paymentHistoryRows}
    </table>

    <div style="margin-top:20px; padding-top:15px; border-top:1px solid ${mailBorder}; color:#6c757d; font-size:12px; text-align:center;">
      <p style="margin-top:10px; font-style:italic;">
        <strong>Note:</strong> This is an automated internal notification from the front desk check-in system.
      </p>
    </div>
  </div>

</div>`;
}
