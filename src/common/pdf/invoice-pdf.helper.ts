import {
  getLineItemsForPetFeeLabel,
  buildPetFeeLineLabelFromTotal,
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
        .toLocaleDateString('en-US', { month: 'short' })
        .toUpperCase();
      const day = String(date.getDate()).padStart(2, '0');
      const year = date.getFullYear();
      return `${month} ${day}, ${year}`;
    };
    const fmtTime = (
      t: Date | string | null | undefined,
      fallback: string,
    ): string => {
      if (!t) return fallback;
      const date = new Date(t);
      if (Number.isNaN(date.getTime())) return fallback;
      return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    };
    /** Header row dates — matches reference: March 2, 2026 */
    const fmtHeaderLongDate = (d: Date | string | null | undefined) => {
      if (!d) return 'N/A';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return 'N/A';
      return date.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    };
    const systemGeneratedAtLine = (includeTime: boolean) => {
      const when = new Date();
      const datePart = fmtShortUpperDate(when);
      if (!includeTime) return `System generated on ${datePart}`;
      const timePart = when.toLocaleString('en-US', {
        timeZone: 'America/Chicago',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return `System generated on ${datePart} · ${timePart} CST`;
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
      if ((currencyCode || '').toUpperCase() === 'USD')
        return `$ ${value.toFixed(2)}`;
      const code = currencyCode || '';
      return `${code} ${value.toFixed(2)}`.trim();
    };

    const bookingCode = bookingDetail.bookingCode || bookingDetail.bookingId;
    const invoiceDatePart = fmtInvoiceDatePart(new Date());
    const invoiceNumber = `INV-${invoiceDatePart}-${bookingCode}`;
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
    const checkInTime = fmtTime(bookingDetail?.checkInDate, '3:00 PM');
    const checkOutTime = fmtTime(bookingDetail?.checkOutDate, '11:00 AM');
    const billedToPhone =
      bookingDetail?.guest?.mobile ||
      bookingDetail?.guest?.phone ||
      bookingDetail?.phone ||
      guest?.mobile ||
      '';
    const billedToEmail =
      bookingDetail?.guest?.email || bookingDetail?.email || guest?.email || '';
    const toAddressLines = this.buildToAddressLines(bookingDetail, guest);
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
      const renderItemsTableHeader = (yTop: number): number => {
        const col = { item: 50, qty: 410, amount: 475 };
        doc.rect(40, yTop - 10, 515, 32).fillAndStroke('#fafafa', '#efefef');
        doc.fillColor('#9ea4b1').fontSize(8).font('Helvetica-Bold');
        doc.text('ITEM NAME', col.item, yTop);
        doc.text('NIGHTS', col.qty, yTop, { width: 40, align: 'right' });
        doc.text('AMOUNT', col.amount, yTop, { width: 75, align: 'right' });
        return yTop + 34;
      };

      const ACCENT_ORANGE = '#F5A623';
      const LABEL_GRAY = '#9CA3AF';
      const BODY_GRAY = '#4B5563';
      const TOP_BAR_H = 7;
      doc.rect(0, 0, doc.page.width, TOP_BAR_H).fill(ACCENT_ORANGE);

      const Y0 = 40 + TOP_BAR_H;

      doc
        .fillColor('#000000')
        .font('Helvetica-Bold')
        .fontSize(26)
        .text('Invoice', 40, Y0);
      doc
        .font('Helvetica')
        .fontSize(12)
        .text(`#${invoiceNumber}`, 40, Y0 + 36);
      if (logoBuffer) {
        doc.image(logoBuffer, 430, Y0 - 2, { fit: [118, 46], align: 'right' });
      }

      const divider1Y = Y0 + 74;
      doc.moveTo(40, divider1Y).lineTo(555, divider1Y).stroke('#E5E7EB');

      const metaTop = Y0 + 92;
      const metaVal = Y0 + 108;
      doc

        .fontSize(8)

        .fillColor(LABEL_GRAY)

        .font('Helvetica')

        .text('Title', 40, metaTop);
      doc

        .fontSize(12)

        .fillColor('#000000')

        .font('Helvetica-Bold')

        .text('Billing Invoice', 40, metaVal);

      doc
        .fontSize(8)
        .fillColor(LABEL_GRAY)
        .font('Helvetica')
        .text('Issue Date', 332, metaTop);
      doc
        .fontSize(10)
        .fillColor('#000000')
        .font('Helvetica-Bold')
        .text(fmtHeaderLongDate(new Date()), 332, metaVal, {
          width: 114,
        });
      doc
        .fontSize(8)
        .fillColor(LABEL_GRAY)
        .font('Helvetica')
        .text('Due Date', 448, metaTop);
      doc
        .fontSize(10)
        .fillColor('#000000')
        .font('Helvetica-Bold')
        .text(
          fmtHeaderLongDate(bookingDetail.checkInDate || new Date()),
          448,
          metaVal,
          { width: 110 },
        );

      const fromTop = Y0 + 148;
      const fromNameY = Y0 + 165;
      const fromAddrStart = Y0 + 184;
      doc
        .fontSize(9)
        .fillColor(LABEL_GRAY)
        .font('Helvetica-Bold')
        .text('FROM', 40, fromTop);
      doc
        .fontSize(12)
        .fillColor('#000000')
        .font('Helvetica-Bold')
        .text("America's Outdoor Adventure Park", 40, fromNameY);
      doc

        .font('Helvetica')

        .fontSize(10)

        .fillColor(BODY_GRAY)

        .text('42162 OK-127', 40, fromAddrStart);
      doc.text('Jay, Oklahoma 74346, US', 40, fromAddrStart + 16);
      doc.text('(888) 660-4620', 40, fromAddrStart + 32);
      doc.text('www.aoapark.com', 40, fromAddrStart + 48);

      const parkColumnBottom = fromAddrStart + 64;
      let tableDividerY = fromAddrStart + 80;

      if (hasGuestProfileDetails) {
        doc
          .fontSize(9)
          .fillColor(LABEL_GRAY)
          .font('Helvetica-Bold')
          .text('TO', 455, fromTop, {
            width: 100,
            align: 'right',
          });

        let guestColumnBottom = fromAddrStart;

        if ((guestName || '').trim()) {
          doc.fillColor('#000000').font('Helvetica-Bold').fontSize(12);
          const fitted = fitOneLine(String(guestName), 200);
          doc.fontSize(fitted.fontSize).text(fitted.text, 355, fromNameY, {
            width: 200,
            align: 'right',
            lineBreak: false,
          });
          guestColumnBottom = Math.max(guestColumnBottom, fromNameY + 22);
        }

        doc.font('Helvetica').fontSize(10).fillColor(BODY_GRAY);
        let guestY = fromAddrStart;
        const toColW = 200;
        const rightOpts = { width: toColW, align: 'right' as const };
        if (billedToPhone) {
          const fitted = fitOneLine(String(billedToPhone), toColW);
          doc.fontSize(fitted.fontSize).text(fitted.text, 355, guestY, {
            ...rightOpts,
            lineBreak: false,
          });
          guestY += 16;
        }
        if (billedToEmail) {
          const fitted = fitOneLine(String(billedToEmail), toColW);
          doc.fontSize(fitted.fontSize).text(fitted.text, 355, guestY, {
            ...rightOpts,
            lineBreak: false,
          });
          guestY += 16;
        }
        // Prevent the TO block from growing too tall; long addresses can push the
        // table down and force totals onto a separate page.
        const maxAddrLines = 3;
        const addrLinesTrimmed =
          toAddressLines.length > maxAddrLines
            ? [
                ...toAddressLines.slice(0, maxAddrLines - 1),
                `${toAddressLines[maxAddrLines - 1]}…`,
              ]
            : toAddressLines;
        for (const addrLine of addrLinesTrimmed) {
          const fitted = fitOneLine(String(addrLine), toColW);
          doc.fontSize(fitted.fontSize).text(fitted.text, 355, guestY, {
            ...rightOpts,
            lineBreak: false,
          });
          guestY += 14;
        }
        guestColumnBottom = Math.max(guestColumnBottom, guestY);
        tableDividerY = Math.max(parkColumnBottom, guestColumnBottom) + 16;
      }
      doc

        .moveTo(40, tableDividerY)

        .lineTo(555, tableDividerY)

        .stroke('#E5E7EB');

      const contentRight = 555;
      const buttonRightInset = 18;
      const buttonBottomInset = 10;
      const col = { item: 50, qty: 410, amount: 475 };
      const tableHeaderTopY = tableDividerY + 22;

      // Precompute row heights and required invoice pages so footer can show correct total pages.
      doc.fillColor('#1f2937').font('Helvetica-Bold').fontSize(10);
      const itemNameW = 340;
      const rowHeights = invoiceItems.map((it) => {
        const name = ellipsizeToLines(String(it.name), {
          width: itemNameW,
          maxLines: 2,
        });
        const h = doc.heightOfString(name, { width: itemNameW });
        return Math.max(22, Math.ceil(h) + 4);
      });
      const simulateInvoicePages = (): number => {
        const maxItemsBottomY = 560; // keeps room for totals/button/note/footer on last invoice page
        let pages = 1;
        let ySim = tableHeaderTopY + 34;
        for (const rh of rowHeights) {
          if (ySim + rh > maxItemsBottomY) {
            pages += 1;
            ySim = 60 + 34;
          }
          ySim += rh;
        }
        // If items end too low to fit the totals section, allocate one extra page.
        // Bottom section starts using y + 354 (system-generated line baseline); see layout below.
        const maxSystemLineY = invoiceItems.length <= 4 ? 775 : 735;
        const bottomSectionTail = 354;
        if (ySim + bottomSectionTail > maxSystemLineY) {
          pages += 1;
        }
        return pages;
      };
      const invoicePages = simulateInvoicePages();
      totalPages = invoicePages + 2; // invoice pages + (terms + additional conditions)

      // Render items table with pagination.
      let y = renderItemsTableHeader(tableHeaderTopY);
      doc.fillColor('#1f2937').font('Helvetica-Bold').fontSize(10);
      const maxItemsBottomY = 560;
      for (let idx = 0; idx < invoiceItems.length; idx++) {
        const it = invoiceItems[idx];
        const rh = rowHeights[idx] || 22;
        if (y + rh > maxItemsBottomY) {
          drawFooter();
          pageNo += 1;
          doc.addPage();
          doc.rect(0, 0, pageW, TOP_BAR_H).fill(ACCENT_ORANGE);
          doc
            .fillColor('#000000')
            .font('Helvetica-Bold')
            .fontSize(14)
            .text('Invoice (continued)', 40, 40 + TOP_BAR_H);
          doc.moveTo(40, 72).lineTo(555, 72).stroke('#E5E7EB');
          y = renderItemsTableHeader(86);
          doc.fillColor('#1f2937').font('Helvetica-Bold').fontSize(10);
        }
        const safeName = ellipsizeToLines(String(it.name), {
          width: itemNameW,
          maxLines: 2,
        });
        doc.text(safeName, col.item, y, { width: itemNameW });
        doc.text(`${it.qty}`, col.qty, y, { width: 40, align: 'right' });
        doc.text(`${fmtMoney(it.subtotal, currency)}`, col.amount, y, {
          width: 75,
          align: 'right',
        });
        y += rh;
      }

      doc
        .moveTo(40, y - 4)
        .lineTo(555, y - 4)
        .stroke('#ececec');

      // If we don't have enough room for totals + button + note + footer, move them to the next page.
      // This avoids shifting the Paid badge upward (which can overlap the item table).
      const maxSystemLineY = invoiceItems.length <= 4 ? 775 : 735;
      const bottomSectionTail = 354; // from y to the "System generated on ..." line
      if (y + bottomSectionTail > maxSystemLineY) {
        drawFooter();
        pageNo += 1;
        doc.addPage();
        doc.rect(0, 0, pageW, TOP_BAR_H).fill(ACCENT_ORANGE);
        doc
          .fillColor('#000000')
          .font('Helvetica-Bold')
          .fontSize(14)
          .text('Invoice (summary)', 40, 40 + TOP_BAR_H);
        doc.moveTo(40, 72).lineTo(555, 72).stroke('#E5E7EB');
        y = 92;
      }
      let totalsLineY = y + 14;
      const totalsLineGap = 30;
      doc.font('Helvetica').fontSize(9).fillColor('#6f7583');
      doc.text('Subtotal', 40, totalsLineY);
      doc.text(`${fmtMoney(subtotal, currency)}`, 460, totalsLineY, {
        width: 95,
        align: 'right',
      });
      if (petFee > 0) {
        totalsLineY += totalsLineGap;
        doc.font('Helvetica').fontSize(9).fillColor('#6f7583');
        doc.text(petFeeLabel, 40, totalsLineY, { width: 380 });
        doc.text(`${fmtMoney(petFee, currency)}`, 460, totalsLineY, {
          width: 95,
          align: 'right',
        });
      }
      totalsLineY += totalsLineGap;
      doc.font('Helvetica').fontSize(9).fillColor('#6f7583');
      doc.text('Taxes', 40, totalsLineY);
      doc.text(`${fmtMoney(taxAmount, currency)}`, 460, totalsLineY, {
        width: 95,
        align: 'right',
      });
      totalsLineY += totalsLineGap;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#21262f');
      if (isPartialPayment) {
        doc.text('Booking Total (USD)', 40, totalsLineY);
        doc.text(
          `${fmtMoney(paymentTotals.bookingTotal, currency)}`,
          460,
          totalsLineY,
          {
            width: 95,
            align: 'right',
          },
        );
        totalsLineY += totalsLineGap;
        doc.font('Helvetica').fontSize(9).fillColor('#12B76A');
        doc.text('Amount Paid (USD)', 40, totalsLineY);
        doc.text(
          `${fmtMoney(paymentTotals.totalPaid, currency)}`,
          460,
          totalsLineY,
          {
            width: 95,
            align: 'right',
          },
        );
        totalsLineY += totalsLineGap;
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#E40046');
        doc.text('Balance Due (USD)', 40, totalsLineY);
        doc.text(
          `${fmtMoney(paymentTotals.balanceDue, currency)}`,
          460,
          totalsLineY,
          {
            width: 95,
            align: 'right',
          },
        );
      } else {
        doc.text(
          isPaid ? 'Total Amount Paid (USD)' : 'Total Amount Due (USD)',
          40,
          totalsLineY,
        );
        doc.text(
          `${fmtMoney(isPaid ? paymentTotals.totalPaid || totalAmount : totalAmount, currency)}`,
          460,
          totalsLineY,
          {
            width: 95,
            align: 'right',
          },
        );
      }

      const totalsBottomY = totalsLineY + 18;
      let noteY: number;
      if (!hidePaymentButton) {
        const buttonW = 132;
        const buttonH = 36;
        const buttonX = contentRight - buttonRightInset - buttonW;
        const buttonY = y + 116 + buttonBottomInset;
        const minButtonY = totalsBottomY + 14;
        const maxButtonY = pageH - 40 - 82 - 104 - 66 - buttonH - 18;
        const safeHi = Math.max(minButtonY, maxButtonY);
        const safeButtonY = clamp(buttonY, minButtonY, safeHi);
        doc
          .rect(buttonX, safeButtonY, buttonW, buttonH)
          .fill(isPaid ? '#12B76A' : '#E40046');
        const paidLabelSize = 12;
        const payLabelSize = 10;
        doc
          .font('Helvetica-Bold')
          .fontSize(isPaid ? paidLabelSize : payLabelSize)
          .fillColor('#ffffff')
          .text(amountButtonText, buttonX, safeButtonY + (isPaid ? 11 : 12), {
            width: buttonW,
            align: 'center',
          });
        if (!isPaid && paymentUrl) {
          doc.link(buttonX, safeButtonY, buttonW, buttonH, paymentUrl);
        }
        noteY = safeButtonY + 58;
      } else {
        noteY = totalsBottomY + 24;
      }
      doc.rect(40, noteY, 515, 82).fill('#FFFBEF');
      doc.rect(40, noteY, 3, 82).fill('#F6A623');
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#202124')
        .text('Note:', 56, noteY + 14);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#6b7280')
        .text(
          'There will be a late payment fee of 10% per annum calculated daily for payments made after the due date',
          56,
          noteY + 36,
          { width: 478 },
        );

      const footerTop = noteY + 104;
      doc.moveTo(40, footerTop).lineTo(555, footerTop).stroke('#ececec');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#202124')
        .text("America's Outdoor Adventure Park", 40, footerTop + 18);
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor('#98a1ad')
        .text(
          '42162 OK-127 · Jay, Oklahoma 74346 · (888) 660-4620 · aoapark.com',
          40,
          footerTop + 44,
          { width: 515, lineBreak: false },
        );
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#98a1ad')
        .text(
          `Check-in: ${checkInTime}  |  Check-out: ${checkOutTime}`,
          40,
          footerTop + 54,
        );
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#98a1ad')
        .text(systemGeneratedAtLine(false), 40, footerTop + 66);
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

  /**
   * Structured bill-to address lines (shown under TO name, before phone/email).
   * Pulls booking billing fields, guest entity, and guest.profile (cart / account).
   */
  private static buildToAddressLines(
    bookingDetail: any,
    guest: InvoicePdfInput['guest'],
  ): string[] {
    const prof = guest?.profile || {};
    const g = bookingDetail?.guest || {};
    const lines: string[] = [];
    const add = (v: unknown) => {
      const s = String(v ?? '').trim();
      if (s && !lines.includes(s)) lines.push(s);
    };

    add(bookingDetail?.billingAddress);
    add(bookingDetail?.address);
    add(prof.addressLine1 || g.addressLine1);
    add(prof.addressLine2 || g.addressLine2);
    add(g.address);

    const city = String(prof.city || g.city || '').trim();
    const state = String(prof.state || g.state || '').trim();
    const zip = String(prof.postalCode || g.postalCode || '').trim();
    const stateZip = [state, zip].filter(Boolean).join(' ').trim();
    const cityLine = [city, stateZip].filter(Boolean).join(', ').trim();
    if (cityLine) add(cityLine);

    add(prof.country || g.country);

    if (lines.length === 0) {
      const addressParts = [
        bookingDetail?.billingAddress,
        bookingDetail?.address,
        g.address,
        g.addressLine1,
        g.addressLine2,
        g.city,
        g.state,
        g.postalCode,
        g.country,
      ]
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      const unique = addressParts.filter(
        (x, i, a) => a.findIndex((y) => y === x) === i,
      );
      if (unique.length) return [unique.join(', ')];
    }

    return lines;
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
