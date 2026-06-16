import {
  getLineItemsForPetFeeLabel,
  buildPetFeeLineLabelFromTotal,
  buildBookingInvoiceNumber,
  formatUnitCodeForDisplay,
  getPetFeeAmount,
  getTaxAmount,
  resolveNightWisePricingLine,
} from '@aoap/aoap-data-layer';
import PDFDocument from 'pdfkit';

export interface InvoicePdfInput {
  bookingDetail: any;
  /** When true, omit Pay/Paid CTA button and payment link (admin invoices). */
  hidePaymentButton?: boolean;
  guest: {
    guestId?: string | number | null;
    email?: string | null;
    mobile?: string | null;
    profile?: {
      firstName?: string | null;
      lastName?: string | null;
      addressLine1?: string | null;
      addressLine2?: string | null;
      city?: string | null;
      state?: string | null;
      postalCode?: string | null;
      country?: string | null;
    } | null;
  };
  logoBuffer?: Buffer | null;
}

export class InvoicePdfHelper {
  /**
   * Ensures `bookingDetail.guest` carries profile mailing address (and contact)
   * from the `Guest` entity passed into the PDF builder, so the TO block can
   * render lines below email even if the API DTO was sparse.
   */
  private static mergeGuestProfileIntoBookingDetail(
    bookingDetail: any,
    guest: InvoicePdfInput['guest'] | null | undefined,
  ): any {
    if (!bookingDetail || guest == null) return bookingDetail;

    const bg: Record<string, unknown> = {
      ...(typeof bookingDetail.guest === 'object' && bookingDetail.guest
        ? { ...bookingDetail.guest }
        : {}),
    };

    const p = guest.profile;
    const setIf = (key: string, val: unknown) => {
      const v = String(val ?? '').trim();
      if (v) bg[key] = v;
    };

    if (guest.guestId != null && bg.guestId == null) {
      bg.guestId = String(guest.guestId);
    }
    setIf('firstName', p?.firstName);
    setIf('lastName', p?.lastName);
    setIf('email', guest.email);
    setIf('phone', guest.mobile);
    setIf('mobile', guest.mobile);
    setIf('addressLine1', p?.addressLine1);
    setIf('addressLine2', p?.addressLine2);
    setIf('city', p?.city);
    setIf('state', p?.state);
    setIf('postalCode', p?.postalCode);
    setIf('country', p?.country);

    const hasAny = Object.values(bg).some(
      (v) => v != null && String(v).trim() !== '',
    );

    return hasAny ? { ...bookingDetail, guest: bg } : bookingDetail;
  }

  /** Mailing-style lines for the invoice TO block (below phone and email). */
  private static buildGuestToAddressLines(
    bookingDetail: any,
    guest: InvoicePdfInput['guest'],
  ): string[] {
    const out: string[] = [];
    const add = (s: unknown) => {
      const t = String(s ?? '').trim();
      if (t) out.push(t);
    };

    const billingOrStreet =
      bookingDetail?.billingAddress ?? bookingDetail?.address;
    if (billingOrStreet != null && String(billingOrStreet).trim()) {
      for (const part of String(billingOrStreet)
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)) {
        add(part);
      }
    }

    const bg = bookingDetail?.guest;
    const p = guest?.profile;

    add(bg?.address ?? bg?.addressLine1 ?? p?.addressLine1);
    add(bg?.addressLine2 ?? p?.addressLine2);

    const city = String(bg?.city ?? p?.city ?? '').trim();
    const state = String(bg?.state ?? p?.state ?? '').trim();
    const postal = String(bg?.postalCode ?? p?.postalCode ?? '').trim();
    const cityState = [city, state].filter(Boolean).join(', ');
    const cityStateZip = [cityState, postal].filter(Boolean).join(' ').trim();
    add(cityStateZip);

    const country = String(bg?.country ?? p?.country ?? '').trim();
    if (country) {
      const prev = cityStateZip.toUpperCase();
      if (!prev.includes(country.toUpperCase())) add(country);
    }

    if (out.length === 0) {
      const addressParts = [
        bookingDetail?.billingAddress,
        bookingDetail?.address,
        bg?.address,
        bg?.addressLine1 ?? p?.addressLine1,
        bg?.addressLine2 ?? p?.addressLine2,
        bg?.city ?? p?.city,
        bg?.state ?? p?.state,
        bg?.postalCode ?? p?.postalCode,
        bg?.country ?? p?.country,
      ]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean);
      const unique = addressParts.filter(
        (x, i, a) => a.findIndex((y) => y === x) === i,
      );
      if (unique.length) return [unique.join(', ')];
    }

    const seen = new Set<string>();
    return out.filter((line) => {
      const key = line.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  static async createBookingInvoicePdf(
    input: InvoicePdfInput,
  ): Promise<Buffer> {
    const { guest, logoBuffer, hidePaymentButton = false } = input;
    const bookingDetail = this.mergeGuestProfileIntoBookingDetail(
      input.bookingDetail,
      guest,
    );
    const fmtDate = (d: Date | string | null | undefined) => {
      if (!d) return 'N/A';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return 'N/A';
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = String(date.getFullYear());
      return `${day}/${month}/${year}`;
    };
    const fmtShortUpperDate = (d: Date | string | null | undefined) => {
      if (!d) return 'N/A';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return 'N/A';
      const month = date
        .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
        .toUpperCase();
      const day = String(date.getUTCDate()).padStart(2, '0');
      const year = date.getUTCFullYear();
      return `${month} ${day}, ${year}`;
    };
    /** Meta row dates — matches reference: Mar 2, 2026 */
    const fmtHeaderShortDate = (d: Date | string | null | undefined) => {
      if (!d) return 'N/A';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return 'N/A';
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    };
    const systemGeneratedAtLine = (includeTime: boolean) => {
      const when = new Date();
      const datePart = fmtShortUpperDate(when);
      if (!includeTime) return `Generated on ${fmtHeaderShortDate(when)}`;
      let h = when.getUTCHours();
      const m = String(when.getUTCMinutes()).padStart(2, '0');
      const s = String(when.getUTCSeconds()).padStart(2, '0');
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      const timePart = `${h}:${m}:${s} ${ampm}`;
      return `System generated on ${datePart} · ${timePart} UTC`;
    };
    const fmtInvoiceDatePart = (d: Date | string | null | undefined) => {
      if (!d) return '00000000';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return '00000000';
      const year = String(date.getFullYear());
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}${month}${day}`;
    };
    const fmtMoney = (value: number, currencyCode?: string) => {
      if ((currencyCode || '').toUpperCase() === 'USD') {
        return `$${value.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
      }
      const code = currencyCode || '';
      return `${code} ${value.toFixed(2)}`.trim();
    };

    const bookingCode = bookingDetail.bookingCode || bookingDetail.bookingId;
    const invoiceNumber =
      String(bookingDetail?.invoiceNumber || '').trim() ||
      buildBookingInvoiceNumber(bookingCode) ||
      `INV-${String(bookingCode || '').replace(/[^A-Za-z0-9_-]/g, '')}`;
    const invoiceNoDisplay = String(invoiceNumber).replace(/^INV-/i, '');
    const guestName = this.resolveGuestDisplayName(bookingDetail, guest);
    const currency = bookingDetail.pricing?.currency || 'USD';
    const subtotal = Number(bookingDetail.pricing?.subtotal || 0);
    const petFee = getPetFeeAmount(bookingDetail.pricing);
    const petFeeLabel = buildPetFeeLineLabelFromTotal(
      getLineItemsForPetFeeLabel(bookingDetail),
      petFee,
    );
    const taxAmount = getTaxAmount(bookingDetail.pricing);
    const totalAmount = Number(bookingDetail.totalAmount || 0);
    const invoiceItems = this.extractInvoiceItems(bookingDetail);
    const taxPercent =
      subtotal > 0 ? Number(((taxAmount / subtotal) * 100).toFixed(1)) : 0;
    const paymentTotals = this.resolveInvoicePaymentTotals(bookingDetail);
    const isPaid = paymentTotals.isFullyPaid;
    const isPartialPayment = paymentTotals.isPartialPayment;
    const amountButtonText = isPaid
      ? 'Paid'
      : isPartialPayment
        ? `Pay ${fmtMoney(paymentTotals.balanceDue, currency)}`
        : `Pay ${fmtMoney(totalAmount, currency)}`;
    const paymentUrl = hidePaymentButton
      ? undefined
      : this.resolvePaymentUrl(bookingDetail);
    const billedToPhone =
      bookingDetail?.guest?.mobile ||
      bookingDetail?.guest?.phone ||
      bookingDetail?.phone ||
      guest?.mobile ||
      '';
    const billedToEmail =
      bookingDetail?.guest?.email || bookingDetail?.email || guest?.email || '';
    const toAddressLines = this.buildGuestToAddressLines(bookingDetail, guest);
    const hasGuestProfileDetails =
      Boolean((guestName || '').trim()) ||
      Boolean((billedToPhone || '').trim()) ||
      Boolean((billedToEmail || '').trim()) ||
      toAddressLines.length > 0;

    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      let totalPages = 3;
      let pageNo = 1;

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      const drawFooter = () => {
        doc
          .font('Helvetica')
          .fontSize(9)
          .text(`-- ${pageNo} of ${totalPages} --`, 0, 790, {
            align: 'center',
          });
      };
      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const clamp = (n: number, lo: number, hi: number) =>
        Math.min(hi, Math.max(lo, n));
      const ellipsizeToWidth = (
        text: string,
        width: number,
        suffix = '…',
      ): string => {
        const raw = String(text ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!raw) return '';
        if (doc.widthOfString(raw) <= width) return raw;
        const suf = suffix;
        const maxW = Math.max(0, width - doc.widthOfString(suf));
        let lo = 0;
        let hi = raw.length;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          const candidate = raw.slice(0, mid);
          if (doc.widthOfString(candidate) <= maxW) lo = mid;
          else hi = mid - 1;
        }
        const head = raw.slice(0, Math.max(0, lo)).trimEnd();
        return head ? `${head}${suf}` : suf;
      };
      const ellipsizeToLines = (
        text: string,
        opts: { width: number; maxLines: number },
      ): string => {
        const raw = String(text ?? '').trim();
        if (!raw) return '';
        const lineH = doc.currentLineHeight(true);
        const maxH = Math.max(1, opts.maxLines) * lineH + 0.1;
        if (doc.heightOfString(raw, { width: opts.width }) <= maxH) return raw;
        let lo = 0;
        let hi = raw.length;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          const candidate = `${raw.slice(0, mid).trimEnd()}…`;
          if (doc.heightOfString(candidate, { width: opts.width }) <= maxH)
            lo = mid;
          else hi = mid - 1;
        }
        return `${raw.slice(0, Math.max(0, lo)).trimEnd()}…`;
      };
      const fitOneLine = (text: string, width: number) => {
        const raw = String(text ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!raw) return { text: '', fontSize: 10 };
        const baseSize = 12;
        // Try shrinking down to min size before ellipsizing.
        const minSize = 9;
        for (let size = baseSize; size >= minSize; size--) {
          doc.fontSize(size);
          if (doc.widthOfString(raw) <= width) {
            return { text: raw, fontSize: size };
          }
        }
        doc.fontSize(minSize);
        return { text: ellipsizeToWidth(raw, width), fontSize: minSize };
      };
      const drawCircleAvatar = (
        cx: number,
        cy: number,
        radius: number,
        fillColor: string,
        letter: string,
      ) => {
        doc.save();
        doc.circle(cx, cy, radius).fill(fillColor);
        const fontSize = Math.max(10, Math.round(radius * 0.95));
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(fontSize);
        const letterW = doc.widthOfString(letter);
        doc.text(letter, cx - letterW / 2, cy - fontSize * 0.38, {
          lineBreak: false,
        });
        doc.restore();
      };
      const setSans = (weight: 'regular' | 'bold' = 'regular') => {
        doc.font(weight === 'bold' ? 'Helvetica-Bold' : 'Helvetica');
      };
      const renderItemsTableHeader = (yTop: number): number => {
        const col = {
          item: 50,
          qty: 258,
          price: 318,
          tax: 408,
          subtotal: 478,
        };
        doc.rect(40, yTop - 8, 515, 28).fill('#F8F8F8');
        setSans('bold');
        doc.fillColor('#9CA3AF').fontSize(7.5);
        doc.text('Item Name', col.item, yTop);
        doc.text('QTY', col.qty, yTop, { width: 34, align: 'center' });
        doc.text('Price', col.price, yTop, { width: 68, align: 'right' });
        doc.text('Tax', col.tax, yTop, { width: 48, align: 'center' });
        doc.text('Subtotal', col.subtotal, yTop, { width: 77, align: 'right' });
        return yTop + 30;
      };

      const ACCENT_ORANGE = '#F5A623';
      const LABEL_GRAY = '#9CA3AF';
      const BODY_GRAY = '#6B7280';
      const BORDER_GRAY = '#E5E7EB';
      const PAY_RED = '#D03B39';
      const PAID_GREEN = '#00A651';
      const TOP_BAR_H = 4;
      doc.rect(0, 0, doc.page.width, TOP_BAR_H).fill(ACCENT_ORANGE);

      const Y0 = 36 + TOP_BAR_H;

      setSans('bold');
      doc
        .fillColor('#111111')
        .fontSize(30)
        .text('INVOICE', 40, Y0, { characterSpacing: 0.5 });
      setSans('regular');
      doc
        .fontSize(10)
        .fillColor(LABEL_GRAY)
        .text(`#${invoiceNumber}`, 40, Y0 + 40);
      if (logoBuffer) {
        doc.image(logoBuffer, 432, Y0 - 4, { fit: [120, 50], align: 'right' });
      }

      const metaTop = Y0 + 72;
      const metaVal = Y0 + 88;
      setSans('regular');
      doc.fontSize(7.5).fillColor(LABEL_GRAY).text('Invoice No', 40, metaTop);
      setSans('bold');
      doc.fontSize(11).fillColor('#111111').text(invoiceNoDisplay, 40, metaVal);
      setSans('regular');
      doc.fontSize(7.5).fillColor(LABEL_GRAY).text('Issue Date', 220, metaTop);
      setSans('bold');
      doc
        .fontSize(11)
        .fillColor('#111111')
        .text(fmtHeaderShortDate(new Date()), 220, metaVal, {
          width: 114,
        });
      setSans('regular');
      doc.fontSize(7.5).fillColor(LABEL_GRAY).text('Due Date', 400, metaTop);
      setSans('bold');
      doc
        .fontSize(11)
        .fillColor('#111111')
        .text(
          fmtHeaderShortDate(bookingDetail.checkInDate || new Date()),
          400,
          metaVal,
          { width: 110 },
        );

      const divider2Y = metaVal + 26;
      doc
        .lineWidth(0.75)
        .moveTo(40, divider2Y)
        .lineTo(555, divider2Y)
        .stroke(BORDER_GRAY);

      const fromTop = divider2Y + 18;
      const avatarR = 13;
      const avatarTextX = 74;
      const fromNameY = fromTop + 4;
      const fromAddrStart = fromNameY + 20;
      const colMidX = 297;

      setSans('regular');
      doc.fontSize(7.5).fillColor(LABEL_GRAY).text('FROM', 40, fromTop);
      drawCircleAvatar(53, fromNameY + 7, avatarR, '#111111', 'A');
      setSans('bold');
      doc
        .fontSize(10.5)
        .fillColor('#111111')
        .text("America's Outdoor Adventure Park", avatarTextX, fromNameY);
      setSans('regular');
      doc
        .fontSize(8.5)
        .fillColor(BODY_GRAY)
        .text('42162 OK-127', avatarTextX, fromAddrStart);
      doc.text('Jay, Oklahoma 74346, US', avatarTextX, fromAddrStart + 13);
      doc.text('(888) 660-4620', avatarTextX, fromAddrStart + 26);
      doc.text('www.aoapark.com', avatarTextX, fromAddrStart + 39);

      const parkColumnBottom = fromAddrStart + 52;
      let tableDividerY = fromAddrStart + 64;

      if (hasGuestProfileDetails) {
        const toColX = 310;
        const toAvatarX = toColX + 14;
        const toTextX = toColX + 36;
        const guestInitial = (
          (guestName || billedToEmail || 'G').trim().charAt(0) || 'G'
        ).toUpperCase();

        setSans('regular');
        doc.fontSize(7.5).fillColor(LABEL_GRAY).text('TO', toColX, fromTop);

        drawCircleAvatar(
          toAvatarX,
          fromNameY + 7,
          avatarR,
          ACCENT_ORANGE,
          guestInitial,
        );

        let guestColumnBottom = fromAddrStart;

        if ((guestName || '').trim()) {
          setSans('bold');
          doc.fillColor('#111111').fontSize(10.5);
          const fitted = fitOneLine(String(guestName), 200);
          doc.fontSize(fitted.fontSize).text(fitted.text, toTextX, fromNameY, {
            width: 200,
            lineBreak: false,
          });
          guestColumnBottom = Math.max(guestColumnBottom, fromNameY + 20);
        }

        setSans('regular');
        doc.fontSize(8.5).fillColor(BODY_GRAY);
        let guestY = fromAddrStart;
        const toColW = 200;
        const leftOpts = { width: toColW, align: 'left' as const };
        if (billedToEmail) {
          const fitted = fitOneLine(String(billedToEmail), toColW);
          doc.fontSize(fitted.fontSize).text(fitted.text, toTextX, guestY, {
            ...leftOpts,
            lineBreak: false,
          });
          guestY += 13;
        }
        if (billedToPhone) {
          const fitted = fitOneLine(String(billedToPhone), toColW);
          doc.fontSize(fitted.fontSize).text(fitted.text, toTextX, guestY, {
            ...leftOpts,
            lineBreak: false,
          });
          guestY += 13;
        }
        if (toAddressLines.length > 0) {
          const fullAddress = toAddressLines.join('\n');
          doc.fontSize(8.5).fillColor(BODY_GRAY);
          doc.text(fullAddress, toTextX, guestY, {
            width: toColW,
            align: 'left',
            lineGap: 1,
            lineBreak: true,
          });
          guestY = doc.y + 2;
        }
        guestColumnBottom = Math.max(guestColumnBottom, guestY);
        tableDividerY = Math.max(parkColumnBottom, guestColumnBottom) + 16;

        doc
          .moveTo(colMidX, fromTop - 4)
          .lineTo(colMidX, tableDividerY - 8)
          .stroke(BORDER_GRAY);
      }
      doc
        .moveTo(40, tableDividerY)
        .lineTo(555, tableDividerY)
        .stroke(BORDER_GRAY);

      const col = {
        item: 50,
        qty: 258,
        price: 318,
        tax: 408,
        subtotal: 478,
      };
      const tableHeaderTopY = tableDividerY + 16;

      // Precompute row heights and required invoice pages so footer can show correct total pages.
      doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10);
      const itemNameW = 190;
      const rowHeights = invoiceItems.map((it) => {
        const name = ellipsizeToLines(String(it.name), {
          width: itemNameW,
          maxLines: 2,
        });
        const h = doc.heightOfString(name, { width: itemNameW });
        return Math.max(22, Math.ceil(h) + 4);
      });
      const simulateInvoicePages = (): number => {
        const maxItemsBottomY = 600;
        let pages = 1;
        let ySim = tableHeaderTopY + 30;
        for (const rh of rowHeights) {
          if (ySim + rh > maxItemsBottomY) {
            pages += 1;
            ySim = 60 + 30;
          }
          ySim += rh;
        }
        const maxSystemLineY = 790;
        const bottomSectionTail = 290;
        if (ySim + bottomSectionTail > maxSystemLineY) {
          pages += 1;
        }
        return pages;
      };
      const invoicePages = simulateInvoicePages();
      totalPages = invoicePages + 2; // invoice pages + (terms + additional conditions)

      // Render items table with pagination.
      let y = renderItemsTableHeader(tableHeaderTopY);
      setSans('bold');
      doc.fillColor('#111111').fontSize(9.5);
      const maxItemsBottomY = 600;
      for (let idx = 0; idx < invoiceItems.length; idx++) {
        const it = invoiceItems[idx];
        const rh = rowHeights[idx] || 22;
        if (y + rh > maxItemsBottomY) {
          drawFooter();
          pageNo += 1;
          doc.addPage();
          doc.rect(0, 0, pageW, TOP_BAR_H).fill(ACCENT_ORANGE);
          setSans('bold');
          doc
            .fillColor('#111111')
            .fontSize(13)
            .text('INVOICE (continued)', 40, 40 + TOP_BAR_H);
          doc
            .lineWidth(0.75)
            .moveTo(40, 72)
            .lineTo(555, 72)
            .stroke(BORDER_GRAY);
          y = renderItemsTableHeader(86);
          setSans('bold');
          doc.fillColor('#111111').fontSize(9.5);
        }
        const safeName = ellipsizeToLines(String(it.name), {
          width: itemNameW,
          maxLines: 2,
        });
        doc.text(safeName, col.item, y, { width: itemNameW });
        setSans('regular');
        doc
          .fontSize(9.5)
          .fillColor('#111111')
          .text(`${it.qty}`, col.qty, y, { width: 34, align: 'center' });
        doc.text(fmtMoney(it.price, currency), col.price, y, {
          width: 68,
          align: 'right',
        });
        doc.text(`${it.taxPercent}%`, col.tax, y, {
          width: 48,
          align: 'center',
        });
        doc.text(fmtMoney(it.subtotal, currency), col.subtotal, y, {
          width: 77,
          align: 'right',
        });
        y += rh;
      }

      doc
        .lineWidth(0.75)
        .moveTo(40, y - 2)
        .lineTo(555, y - 2)
        .stroke(BORDER_GRAY);

      const maxSystemLineY = 790;
      const bottomSectionTail = 290;
      if (y + bottomSectionTail > maxSystemLineY) {
        drawFooter();
        pageNo += 1;
        doc.addPage();
        doc.rect(0, 0, pageW, TOP_BAR_H).fill(ACCENT_ORANGE);
        doc
          .fillColor('#000000')
          .font('Helvetica-Bold')
          .fontSize(14)
          .text('INVOICE (summary)', 40, 40 + TOP_BAR_H);
        doc.moveTo(40, 72).lineTo(555, 72).stroke(BORDER_GRAY);
        y = 92;
      }
      const totalsLabelX = 310;
      const totalsValueX = 460;
      const totalsValueW = 95;
      let totalsLineY = y + 12;
      const totalsLineGap = 18;
      setSans('regular');
      doc.fontSize(8.5).fillColor(BODY_GRAY);
      doc.text('Subtotal', totalsLabelX, totalsLineY, {
        width: 140,
        align: 'right',
      });
      setSans('bold');
      doc
        .fillColor('#111111')
        .text(`${fmtMoney(subtotal, currency)}`, totalsValueX, totalsLineY, {
          width: totalsValueW,
          align: 'right',
        });
      if (petFee > 0) {
        totalsLineY += totalsLineGap;
        setSans('regular');
        doc.fontSize(8.5).fillColor(BODY_GRAY);
        doc.text(petFeeLabel, totalsLabelX, totalsLineY, {
          width: 140,
          align: 'right',
        });
        setSans('bold');
        doc
          .fillColor('#111111')
          .text(`${fmtMoney(petFee, currency)}`, totalsValueX, totalsLineY, {
            width: totalsValueW,
            align: 'right',
          });
      }
      totalsLineY += totalsLineGap;
      setSans('regular');
      doc.fontSize(8.5).fillColor(BODY_GRAY);
      const taxLabel = `Oklahoma Sales Tax (${taxPercent}% On ${Math.round(subtotal)})`;
      doc.text(taxLabel, 40, totalsLineY, { width: 410, align: 'right' });
      setSans('bold');
      doc
        .fillColor('#111111')
        .text(`${fmtMoney(taxAmount, currency)}`, totalsValueX, totalsLineY, {
          width: totalsValueW,
          align: 'right',
        });
      totalsLineY += totalsLineGap;
      setSans('bold');
      doc.fontSize(9.5).fillColor('#111111');
      if (isPartialPayment) {
        doc.text('Booking Total (USD)', totalsLabelX, totalsLineY, {
          width: 150,
          align: 'right',
        });
        doc.text(
          `${fmtMoney(paymentTotals.bookingTotal, currency)}`,
          totalsValueX,
          totalsLineY,
          {
            width: totalsValueW,
            align: 'right',
          },
        );
        totalsLineY += totalsLineGap;
        doc.font('Helvetica').fontSize(9).fillColor('#12B76A');
        doc.text('Amount Paid (USD)', totalsLabelX, totalsLineY, {
          width: 150,
          align: 'right',
        });
        doc.text(
          `${fmtMoney(paymentTotals.totalPaid, currency)}`,
          totalsValueX,
          totalsLineY,
          {
            width: totalsValueW,
            align: 'right',
          },
        );
        totalsLineY += totalsLineGap;
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#E40046');
        doc.text('Balance Due (USD)', totalsLabelX, totalsLineY, {
          width: 150,
          align: 'right',
        });
        doc.text(
          `${fmtMoney(paymentTotals.balanceDue, currency)}`,
          totalsValueX,
          totalsLineY,
          {
            width: totalsValueW,
            align: 'right',
          },
        );
      } else {
        const totalLabel = isPaid
          ? 'Total Amount Paid (USD)'
          : 'Total Amount Due (USD)';
        const totalValue = fmtMoney(
          isPaid ? paymentTotals.totalPaid || totalAmount : totalAmount,
          currency,
        );
        setSans('bold');
        doc.fontSize(9.5).fillColor('#111111');
        doc.text(totalLabel, 40, totalsLineY, { width: 410, align: 'right' });
        doc.text(totalValue, totalsValueX, totalsLineY, {
          width: totalsValueW,
          align: 'right',
        });
      }

      const totalsBottomY = totalsLineY + 16;
      let noteY: number;
      if (!hidePaymentButton) {
        const buttonH = 32;
        const buttonY = totalsBottomY + 12;
        const safeButtonY = clamp(buttonY, totalsBottomY + 8, pageH - 180);
        setSans('bold');
        doc.fontSize(10);
        const buttonTextW = doc.widthOfString(amountButtonText);
        const buttonPadX = 26;
        const buttonW = Math.min(
          188,
          Math.max(124, Math.ceil(buttonTextW + buttonPadX)),
        );
        const buttonX = 555 - buttonW;
        doc
          .roundedRect(buttonX, safeButtonY, buttonW, buttonH, 3)
          .fill(isPaid ? PAID_GREEN : PAY_RED);
        doc
          .fillColor('#ffffff')
          .text(amountButtonText, buttonX, safeButtonY + 10, {
            width: buttonW,
            align: 'center',
            lineBreak: false,
          });
        if (!isPaid && paymentUrl) {
          doc.link(buttonX, safeButtonY, buttonW, buttonH, paymentUrl);
        }
        noteY = safeButtonY + buttonH + 14;
      } else {
        noteY = totalsBottomY + 20;
      }
      const noteH = 64;
      doc.rect(40, noteY, 515, noteH).fill('#FFF9F0');
      doc.rect(40, noteY, 5, noteH).fill(ACCENT_ORANGE);
      setSans('bold');
      doc
        .fontSize(9)
        .fillColor('#111111')
        .text('Note:', 54, noteY + 12);
      setSans('regular');
      doc
        .fontSize(7.5)
        .fillColor(BODY_GRAY)
        .text(
          'There will be a late payment fee of 10% per annum calculated daily for payments made after the due date',
          54,
          noteY + 28,
          { width: 486 },
        );

      const footerTop = noteY + noteH + 14;
      doc
        .lineWidth(0.75)
        .moveTo(40, footerTop)
        .lineTo(555, footerTop)
        .stroke(BORDER_GRAY);
      setSans('bold');
      doc
        .fontSize(8.5)
        .fillColor('#333333')
        .text("America's Outdoor Adventure Park", 40, footerTop + 12);
      setSans('regular');
      doc
        .fontSize(7)
        .fillColor(LABEL_GRAY)
        .text(
          '42162 OK-127 · Jay, Oklahoma 74346 · (888) 660-4620 · aoapark.com',
          40,
          footerTop + 26,
          { width: 515, lineBreak: false },
        );
      doc
        .lineWidth(0.75)
        .moveTo(40, footerTop + 38)
        .lineTo(555, footerTop + 38)
        .stroke(BORDER_GRAY);
      doc
        .fontSize(7.5)
        .fillColor(LABEL_GRAY)
        .text(systemGeneratedAtLine(false), 40, footerTop + 44);
      drawFooter();

      pageNo += 1;
      doc.addPage();
      doc
        .fillColor('#1f2937')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('Terms & Notes:');
      doc.moveDown(0.6);
      doc.fillColor('#9aa0a6').font('Helvetica').fontSize(9).lineGap(2);
      doc.text(
        'The following terms and conditions govern the provision of services and/or goods by AOAP OPERATIONS LLC ("the Company") to the recipient of this invoice ("the Client"). By accepting these services and/or goods, the Client agrees to be bound by these terms and conditions in their entirety.',
      );
      doc.moveDown(0.6);
      doc.text(
        "1. Payment Terms: Payment is due as specified below based on the accommodation type and booking date. All payments shall be made in United States Dollars (USD) via credit or debit card. Late payment fees may apply as outlined above. The Client shall be responsible for all costs associated with the collection of overdue payments, including but not limited to reasonable attorney's fees.",
      );
      doc.moveDown(0.5);
      doc.text(
        '   • Late Payment Fee: For any balance not paid within ten (10) days of the applicable due date, a late payment fee of 1% of the total balance per day will be charged, with a maximum cumulative late payment fee of 10% of the total balance.',
      );
      doc.moveDown(0.5);
      doc.text(
        "2. Property Access and Waiver: Prior to stepping foot onto any property owned, leased, or controlled by the Company, the Client, and any individuals accompanying the Client, will be required to sign a separate waiver and release of liability. This waiver will outline the inherent risks associated with being on the property and will release the Company from certain liabilities to the fullest extent permitted by law. Access to the property will be denied if the Client or their accompanying individuals fail to sign the required waiver. The Client acknowledges that signing this waiver is a condition precedent to receiving the services and/or goods at the Company's property.",
      );
      doc.moveDown(0.5);
      doc.text('3. Cancellation Policy:');
      doc.moveDown(0.5);
      doc.text(
        'Cancellation policies vary based on the type of accommodation booked:',
      );
      doc.moveDown(0.5);
      doc.text(
        '   • Dry and Wet Cabins: Cancellation 30 days or more from arrival: Full refund of the initial 25% deposit. Cancellation 29 days or less from arrival: Cabin put back in inventory. If it re-rents, full refund minus a $50 cancellation fee. If it does not re-rent, the full amount is forfeited.',
      );
      doc.moveDown(0.5);
      doc.text(
        '   • RV Sites: Cancellation 14 days or more from arrival: Full refund of the initial 25% deposit. Cancellation 13 days or less from arrival: Site put back in inventory. If it re-rents, full refund. If it does not re-rent, 75% of the total amount is refundable (25% deposit retained).',
      );
      doc.moveDown(0.5);
      doc.text(
        '   • Primitive Camp Sites: Can cancel at any time. Reservation Transfers: Reservations for Cabins and RV Sites are transferable if the reservation information is updated and a new credit card is put on file.',
      );
      doc.moveDown(0.5);
      doc.text(
        "Cancellation Procedure (All Types): All cancellations must be communicated to the Company via telephone at 888-660-4620 and specifically request to speak with the sales department. Online cancellations, emails, or any other form of communication will not be accepted. The cancellation will only be deemed effective upon confirmation from a representative of the Company's sales department.",
      );
      doc.moveDown(0.5);
      doc.text(
        '4. Security Deposit: A refundable security deposit will be charged when the booking is paid in full, as follows: Wet Cabins: $200, Dry Cabins: $100, RV Sites: $50, Primitive Camp Sites: $0. Upon check-out, if the accommodation is in good condition (cabins are as expected, RV sites are free of trash and no damage to hook-ups), the full security deposit will be refunded. (Note: The Company may implement a credit card hold for the security deposit if the system allows.)',
      );
      drawFooter();

      pageNo += 1;
      doc.addPage();
      doc
        .fillColor('#1f2937')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('Additional Conditions');
      doc.moveDown(0.6);
      doc.fillColor('#9aa0a6').font('Helvetica').fontSize(9).lineGap(2);
      doc.fillColor('#9aa0a6').font('Helvetica').fontSize(9).lineGap(2);
      doc.text(
        '5. No Chargebacks: The Client irrevocably agrees not to initiate any chargeback or dispute with their credit card company or bank regarding the payments made for the services and/or goods provided by the Company, except in cases of clear and demonstrable fraud directly attributable to the Company. The Client acknowledges that initiating an unwarranted chargeback will result in additional administrative fees and potential legal action to recover the disputed funds and associated costs. By accepting these terms, the Client waives their right to initiate a chargeback for reasons other than the aforementioned fraud.',
      );
      doc.moveDown(0.5);
      doc.text(
        "6. Limitation of Liability: To the maximum extent permitted by applicable law, the Company, AOAP OPERATIONS LLC, shall not be liable for any indirect, incidental, special, consequential, or punitive damages (including, without limitation, damages for loss of profits, data, use, goodwill, or other intangible losses) arising out of or relating to the services and/or goods provided, even if the Company has been advised of the possibility of such damages. The Company's total liability to the Client for any claim arising out of or relating to these terms and conditions or the services and/or goods provided shall not exceed the total amount paid by the Client to the Company under this invoice.",
      );
      doc.moveDown(0.5);
      doc.text(
        '7. Rental Agreement: A Rental Agreement must be signed PRIOR to arrival for Cabin and RV Site bookings (ideally via the booking engine).',
      );
      doc.moveDown(0.5);
      doc.text(
        '8. Nightly Minimum: Cabins & RV Sites: 2-night minimum. 3-night minimum for major holidays (Memorial Day, July 4th, Labor Day, and Thanksgiving weekend) and certain special events. Staff may override for 1-night rentals when appropriate. Primitive Camp Sites: No nightly minimum.',
      );
      doc.moveDown(0.5);
      doc.text(
        '9. Check-in/Check-out Times: 3:00 PM check-in / 11:00 AM check-out for all accommodation types. VIP packages may have adjusted times.',
      );
      doc.moveDown(0.5);
      doc.text(
        '10. Governing Law and Jurisdiction: This invoice and the terms and conditions contained herein shall be governed by and construed in accordance with the laws of the applicable jurisdiction, without regard to conflict of laws principles. Any legal action or proceeding arising out of or relating to this invoice or these terms and conditions shall be brought exclusively in competent courts, and the Client hereby submits to such jurisdiction.',
      );
      doc.moveDown(0.5);
      doc.text(
        '11. Entire Agreement: This invoice, together with any attached exhibits or referenced documents, constitutes the entire agreement between the parties with respect to the subject matter hereof and supersedes all prior or contemporaneous communications and proposals, whether oral or written, between the parties.',
      );
      doc.moveDown(0.5);
      doc.text(
        '12. Severability: If any provision of these terms and conditions is held to be invalid, illegal, or unenforceable for any reason, such provision shall be modified to the minimum extent necessary to make it valid, legal, and enforceable, and the remaining provisions shall continue in full force and effect.',
      );
      doc.moveDown(0.5);
      doc.text(
        '13. Amendments: These terms and conditions may only be amended or modified in a written document signed by authorized representatives of both the Company and the Client.',
      );
      doc.moveDown(0.5);
      doc.text(
        '14. Pets: Some cabins will be designated as pet-friendly. Specific pet policies, including a separate pet agreement and potential pet deposit, may apply to designated cabins.',
      );
      doc.moveDown(1.2);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#98a1ad')
        .text(systemGeneratedAtLine(true), 40, undefined, {
          width: 515,
        });
      drawFooter();

      doc.end();
    });
  }

  private static resolveGuestDisplayName(
    bookingDetail: any,
    guest: InvoicePdfInput['guest'],
  ): string {
    const candidates: Array<{ first?: string | null; last?: string | null }> = [
      { first: guest?.profile?.firstName, last: guest?.profile?.lastName },
      {
        first: bookingDetail?.guest?.firstName,
        last: bookingDetail?.guest?.lastName,
      },
      {
        first: bookingDetail?.units?.[0]?.guests?.[0]?.firstName,
        last: bookingDetail?.units?.[0]?.guests?.[0]?.lastName,
      },
    ];

    for (const c of candidates) {
      const fullName = `${c.first || ''} ${c.last || ''}`.trim();
      if (fullName) return fullName;
    }

    return guest?.email?.split('@')[0] || 'Guest';
  }

  private static extractInvoiceItems(bookingDetail: any): Array<{
    name: string;
    price: number;
    qty: number;
    taxPercent: number;
    subtotal: number;
  }> {
    const pbItems = Array.isArray(
      bookingDetail?.pricing?.pricingBreakdown?.items,
    )
      ? bookingDetail.pricing.pricingBreakdown.items
      : [];

    if (pbItems.length > 0) {
      const units = Array.isArray(bookingDetail?.units)
        ? bookingDetail.units
        : [];

      const taxAmount = Number(bookingDetail?.pricing?.taxAmount || 0);
      const subtotalAll = Number(bookingDetail?.pricing?.subtotal || 0);
      const taxPercentAll =
        subtotalAll > 0
          ? Number(((taxAmount / subtotalAll) * 100).toFixed(2))
          : 0;

      return pbItems.map((it: any, idx: number) => {
        // Prefer index alignment (validated in booking service).
        const unit = units.length === pbItems.length ? units[idx] : null;

        // Fallback lookup by productId/unitId if index alignment isn't reliable.
        const matchedUnit =
          unit ||
          units.find((u: any) => {
            const pbProductId =
              it.productId != null ? String(it.productId) : '';
            const pbUnitId = it.unitId != null ? String(it.unitId) : '';
            const uProductId =
              u?.product?.productId != null ? String(u.product.productId) : '';
            const uUnitId =
              u?.unit?.unitId != null ? String(u.unit.unitId) : '';
            const productOk = pbProductId ? pbProductId === uProductId : true;
            const unitOk = pbUnitId ? pbUnitId === uUnitId : true;
            return productOk && unitOk;
          }) ||
          null;

        const productName =
          matchedUnit?.product?.name ||
          it.productName ||
          it.title ||
          it.name ||
          `Booking Item ${idx + 1}`;

        // Your unit is stored as a code like `STAY_CABINS_D20`.
        // For invoices we want the human token (e.g. `D20`) and not the raw prefix.
        const rawUnitCode =
          matchedUnit?.unit?.unitCode || it.unitCode || matchedUnit?.unit?.name;

        const preferredUnitName = matchedUnit?.unit?.name;
        const unitDisplay =
          preferredUnitName && !String(preferredUnitName).startsWith('STAY_')
            ? String(preferredUnitName)
            : rawUnitCode
              ? formatUnitCodeForDisplay(String(rawUnitCode))
              : '';

        // Keep unit on the same line to match invoice style.
        const displayName = unitDisplay
          ? `${productName}  Unit: ${unitDisplay}`
          : productName;

        const nightLine = resolveNightWisePricingLine({
          productName,
          unitCode: rawUnitCode ? String(rawUnitCode) : undefined,
          itemTotal: it.itemTotal,
          unitPrice: it.unitPrice,
          pricePerNight: it.pricePerNight,
          stayNights: it.stayNights,
          quantity: it.quantity,
          startDate: matchedUnit?.startDate ?? bookingDetail?.checkInDate,
          endDate: matchedUnit?.endDate ?? bookingDetail?.checkOutDate,
          rateSnapshot: it.rateSnapshot ?? matchedUnit?.rateSnapshot,
        });

        return {
          name: String(displayName),
          price: nightLine.pricePerNight,
          qty: nightLine.stripeQuantity,
          taxPercent: taxPercentAll,
          subtotal: nightLine.lineTotal,
        };
      });
    }

    const units = Array.isArray(bookingDetail?.units)
      ? bookingDetail.units
      : [];
    const total = Number(
      bookingDetail?.pricing?.subtotal || bookingDetail?.totalAmount || 0,
    );
    const perUnit = units.length > 0 ? total / units.length : total;
    const taxAmount = Number(bookingDetail?.pricing?.taxAmount || 0);
    const taxPercent =
      total > 0 ? Number(((taxAmount / total) * 100).toFixed(2)) : 0;
    return units.map((u: any) => {
      const nightLine = resolveNightWisePricingLine({
        productName: u.product?.name || 'Booking Item',
        unitCode: u.unit?.unitCode ?? u.unit?.name,
        itemTotal: perUnit,
        quantity: u.quantity,
        startDate: u.startDate ?? bookingDetail?.checkInDate,
        endDate: u.endDate ?? bookingDetail?.checkOutDate,
        rateSnapshot: u.rateSnapshot,
      });
      return {
        name: `${u.product?.name || 'Booking Item'}${u.unit?.name ? ` - ${u.unit.name}` : ''}`,
        price: nightLine.pricePerNight,
        qty: nightLine.stripeQuantity,
        taxPercent,
        subtotal: nightLine.lineTotal,
      };
    });
  }

  /** Paid / balance breakdown for partial-payment invoices. */
  private static resolveInvoicePaymentTotals(bookingDetail: any): {
    bookingTotal: number;
    totalPaid: number;
    balanceDue: number;
    isPartialPayment: boolean;
    isFullyPaid: boolean;
  } {
    const paidStatuses = ['COMPLETED', 'SUCCESS', 'PAID', 'FULLY_PAID'];
    const normalize = (v: unknown) => String(v || '').toUpperCase();
    const bookingTotal = Number(
      bookingDetail?.pricing?.totalAmount || bookingDetail?.totalAmount || 0,
    );
    const payments = Array.isArray(bookingDetail?.payments)
      ? bookingDetail.payments
      : [];
    let totalPaid = 0;
    for (const p of payments) {
      if (!p) continue;
      const isActive = p.isActive == null || Boolean(p.isActive);
      const ps = normalize((p as any).status || (p as any).paymentStatus);
      const amount = Number((p as any).amount || 0);
      if (isActive && paidStatuses.includes(ps) && amount > 0) {
        totalPaid += amount;
      }
    }
    const balanceDue =
      bookingDetail?.remainingBalance != null
        ? Math.max(0, Number(bookingDetail.remainingBalance))
        : Math.max(0, bookingTotal - totalPaid);
    const isFullyPaid = this.isBookingPaid(bookingDetail) || balanceDue <= 0.5;
    const isPartialPayment =
      !isFullyPaid && totalPaid > 0.5 && balanceDue > 0.5;
    return {
      bookingTotal,
      totalPaid,
      balanceDue,
      isPartialPayment,
      isFullyPaid,
    };
  }

  private static isBookingPaid(bookingDetail: any): boolean {
    const normalize = (v: unknown) => String(v || '').toUpperCase();
    const paidStatuses = ['COMPLETED', 'SUCCESS', 'PAID', 'FULLY_PAID'];

    const statusValues: string[] = [
      normalize(bookingDetail?.status),
      normalize(bookingDetail?.paymentStatus),
      normalize(bookingDetail?.bookingStatus),
    ];

    if (statusValues.some((s) => paidStatuses.includes(s))) return true;

    const payments = Array.isArray(bookingDetail?.payments)
      ? bookingDetail.payments
      : [];
    let totalPaid = 0;
    for (const p of payments) {
      if (!p) continue;
      const isActive = p.isActive == null || Boolean(p.isActive);
      const ps = normalize((p as any).status || (p as any).paymentStatus);
      const amount = Number((p as any).amount || 0);
      if (isActive && paidStatuses.includes(ps)) {
        if (amount > 0) totalPaid += amount;
        else return true;
      }
    }

    // Fallback: mark paid when completed payment amount covers total.
    const totalAmount = Number(bookingDetail?.totalAmount || 0);
    if (totalAmount > 0 && totalPaid >= totalAmount) {
      return true;
    }

    return false;
  }

  private static resolvePaymentUrl(bookingDetail: any): string | undefined {
    const candidates: unknown[] = [
      bookingDetail?.stripeCheckoutUrl,
      bookingDetail?.paymentUrl,
      bookingDetail?.checkoutUrl,
      bookingDetail?.paymentLink,
      bookingDetail?.payments?.[0]?.checkoutUrl,
      bookingDetail?.payments?.[0]?.paymentUrl,
      bookingDetail?.payments?.[0]?.paymentLink,
      bookingDetail?.payment?.checkoutUrl,
      bookingDetail?.payment?.paymentUrl,
      bookingDetail?.payment?.paymentLink,
      bookingDetail?.checkoutSession?.checkoutUrl,
      bookingDetail?.checkoutSession?.url,
    ];

    for (const c of candidates) {
      const raw = String(c || '').trim();
      if (/^https?:\/\//i.test(raw)) return raw;
    }
    return undefined;
  }
}
