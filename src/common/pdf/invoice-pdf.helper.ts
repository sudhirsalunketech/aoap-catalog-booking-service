import PDFDocument from 'pdfkit';

export interface InvoicePdfInput {
  bookingDetail: any;
  guest: {
    email?: string | null;
    mobile?: string | null;
    profile?: { firstName?: string | null; lastName?: string | null } | null;
  };
  logoBuffer?: Buffer | null;
}

export class InvoicePdfHelper {
  static async createBookingInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
    const { bookingDetail, guest, logoBuffer } = input;
    const fmtDate = (d: Date | string | null | undefined) => {
      if (!d) return 'N/A';
      const date = new Date(d);
      if (Number.isNaN(date.getTime())) return 'N/A';
      return date.toLocaleDateString('en-US');
    };

    const bookingCode = bookingDetail.bookingCode || bookingDetail.bookingId;
    const guestName = this.resolveGuestDisplayName(bookingDetail, guest);
    const currency = bookingDetail.pricing?.currency || 'USD';
    const subtotal = Number(bookingDetail.pricing?.subtotal || 0);
    const taxAmount = Number(bookingDetail.pricing?.taxAmount || 0);
    const totalAmount = Number(bookingDetail.totalAmount || 0);
    const invoiceItems = this.extractInvoiceItems(bookingDetail);

    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const totalPages = 3;
      let pageNo = 1;

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      const drawFooter = () => {
        doc
          .font('Helvetica')
          .fontSize(9)
          .text(`-- ${pageNo} of ${totalPages} --`, 0, 790, { align: 'center' });
      };

      if (logoBuffer) {
        // Logo at top-left similar to reference invoice.
        doc.image(logoBuffer, 60, 30, { fit: [140, 60] });
      }
      doc.fontSize(18).text('INVOICE', 430, 45, { align: 'right', width: 120 });

      doc
        .fontSize(10)
        .text("America's Outdoor Adventure Park", 40, 92)
        .text('(888) 660-4620')
        .text('42162 OK-127')
        .text('Jay, Oklahoma, 74346')
        .text('US')
        .text('www.aoapark.com');

      doc
        .fontSize(10)
        .text('Invoice No', 360, 92)
        .font('Helvetica-Bold')
        .text(`INV-${bookingCode}`, 430, 92)
        .font('Helvetica')
        .text('Issue Date', 360, 112)
        .text(fmtDate(new Date()), 430, 112)
        .text('Due Date', 360, 132)
        .text(fmtDate(bookingDetail.checkInDate), 430, 132)
        .font('Helvetica-Bold')
        .text(`Pay ${currency} ${totalAmount.toFixed(2)}`, 360, 156, {
          width: 180,
          align: 'right',
        })
        .font('Helvetica');

      doc.moveTo(40, 190).lineTo(555, 190).stroke('#d0d0d0');
      doc.fontSize(11).font('Helvetica-Bold').text('Billed to', 40, 200);
      doc.font('Helvetica').fontSize(10);
      doc.text(guestName, 40, 218);
      doc.text(guest.mobile || 'N/A');
      doc.text(guest.email || 'N/A');

      let y = 285;
      const col = { item: 40, price: 320, qty: 390, tax: 445, sub: 500 };
      doc.fontSize(9).font('Helvetica-Bold');
      doc.text('ITEM NAME', col.item, y);
      doc.text('PRICE', col.price, y, { width: 60, align: 'right' });
      doc.text('QTY', col.qty, y, { width: 35, align: 'right' });
      doc.text('TAX', col.tax, y, { width: 45, align: 'right' });
      doc.text('SUBTOTAL', col.sub, y, { width: 55, align: 'right' });
      doc.moveTo(40, y + 14).lineTo(555, y + 14).stroke('#d0d0d0');
      y += 22;
      doc.font('Helvetica').fontSize(9);

      for (const it of invoiceItems) {
        doc.text(it.name, col.item, y, { width: 255 });
        doc.text(`${currency} ${it.price.toFixed(2)}`, col.price, y, {
          width: 60,
          align: 'right',
        });
        doc.text(`${it.qty}`, col.qty, y, { width: 35, align: 'right' });
        doc.text(`${it.taxPercent}%`, col.tax, y, { width: 45, align: 'right' });
        doc.text(`${currency} ${it.subtotal.toFixed(2)}`, col.sub, y, {
          width: 55,
          align: 'right',
        });
        y += 18;
      }

      y += 10;
      doc.moveTo(320, y).lineTo(555, y).stroke('#d0d0d0');
      y += 8;
      doc.fontSize(10).text('Subtotal', 360, y);
      doc.text(`${currency} ${subtotal.toFixed(2)}`, 480, y, {
        width: 75,
        align: 'right',
      });
      y += 18;
      doc.text('Tax', 360, y);
      doc.text(`${currency} ${taxAmount.toFixed(2)}`, 480, y, {
        width: 75,
        align: 'right',
      });
      y += 18;
      doc.font('Helvetica-Bold').text('Amount Due', 360, y);
      doc.text(`${currency} ${totalAmount.toFixed(2)}`, 480, y, {
        width: 75,
        align: 'right',
      });
      doc.font('Helvetica');

      y += 34;
      doc.fontSize(10).font('Helvetica-Bold').text('Terms & Notes:', 40, y);
      y += 16;
      doc
        .font('Helvetica')
        .fontSize(8)
        .text(
          'Payment is due as per booking terms. Cancellation and property policies apply as defined by AOAP.',
          40,
          y,
          { width: 515 },
        );
      y += 24;
      doc.text(
        `Booking: ${bookingCode} | Check-in: ${fmtDate(
          bookingDetail.checkInDate,
        )} | Check-out: ${fmtDate(bookingDetail.checkOutDate)} | Guests: ${
          bookingDetail.totalGuests || 0
        }`,
        40,
        y,
        { width: 515 },
      );
      drawFooter();

      pageNo += 1;
      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(12).text('Terms & Notes:');
      doc.moveDown(0.6);
      doc.font('Helvetica').fontSize(9);
      doc.text(
        'The following terms and conditions govern the provision of services and/or goods by AOAP OPERATIONS LLC ("the Company") to the recipient of this invoice ("the Client"). By accepting these services and/or goods, the Client agrees to be bound by these terms and conditions in their entirety.',
      );
      doc.moveDown(0.6);
      doc.text(
        "1. Payment Terms: Payment is due as specified below based on the accommodation type and booking date. All payments shall be made in United States Dollars (USD) via credit or debit card. Late payment fees may apply as outlined above. The Client shall be responsible for all costs associated with the collection of overdue payments, including but not limited to reasonable attorney's fees.",
      );
      doc.moveDown(0.5);
      doc.text(
        'Late Payment Fee: For any balance not paid within ten (10) days of the applicable due date, a late payment fee of 1% of the total balance per day will be charged, with a maximum cumulative late payment fee of 10% of the total balance.',
      );
      doc.moveDown(0.5);
      doc.text(
        "2. Property Access and Waiver: Prior to stepping foot onto any property owned, leased, or controlled by the Company, the Client, and any individuals accompanying the Client, will be required to sign a separate waiver and release of liability. This waiver will outline the inherent risks associated with being on the property and will release the Company from certain liabilities to the fullest extent permitted by law. Access to the property will be denied if the Client or their accompanying individuals fail to sign the required waiver. The Client acknowledges that signing this waiver is a condition precedent to receiving the services and/or goods at the Company's property.",
      );
      doc.moveDown(0.5);
      doc.text(
        '3. Cancellation Policy: Cancellation policies vary based on the type of accommodation booked.',
      );
      doc.moveDown(0.5);
      doc.text(
        'Dry and Wet Cabins: Cancellation 30 days or more from arrival: Full refund of the initial 25% deposit. Cancellation 29 days or less from arrival: Cabin put back in inventory. If it re-rents, full refund minus a $50 cancellation fee. If it does not re-rent, the full amount is forfeited.',
      );
      doc.moveDown(0.5);
      doc.text(
        'RV Sites: Cancellation 14 days or more from arrival: Full refund of the initial 25% deposit. Cancellation 13 days or less from arrival: Site put back in inventory. If it re-rents, full refund. If it does not re-rent, 75% of the total amount is refundable (25% deposit retained).',
      );
      doc.moveDown(0.5);
      doc.text(
        'Primitive Camp Sites: Can cancel at any time. Reservation Transfers: Reservations for Cabins and RV Sites are transferable if the reservation information is updated and a new credit card is put on file.',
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
      doc.font('Helvetica-Bold').fontSize(12).text('Additional Conditions');
      doc.moveDown(0.6);
      doc.font('Helvetica').fontSize(9);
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
        .font('Helvetica-Oblique')
        .fontSize(8)
        .text(`Generated on ${new Date().toLocaleString('en-US')} CST`, 40, undefined, {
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
      { first: bookingDetail?.guest?.firstName, last: bookingDetail?.guest?.lastName },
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
    const pbItems = Array.isArray(bookingDetail?.pricing?.pricingBreakdown?.items)
      ? bookingDetail.pricing.pricingBreakdown.items
      : [];

    if (pbItems.length > 0) {
      const units = Array.isArray(bookingDetail?.units) ? bookingDetail.units : [];

      const taxAmount = Number(bookingDetail?.pricing?.taxAmount || 0);
      const subtotalAll = Number(bookingDetail?.pricing?.subtotal || 0);
      const taxPercentAll =
        subtotalAll > 0 ? Number(((taxAmount / subtotalAll) * 100).toFixed(2)) : 0;

      return pbItems.map((it: any, idx: number) => {
        // Prefer index alignment (validated in booking service).
        const unit = units.length === pbItems.length ? units[idx] : null;

        // Fallback lookup by productId/unitId if index alignment isn't reliable.
        const matchedUnit =
          unit ||
          units.find((u: any) => {
            const pbProductId = it.productId != null ? String(it.productId) : '';
            const pbUnitId = it.unitId != null ? String(it.unitId) : '';
            const uProductId = u?.product?.productId != null ? String(u.product.productId) : '';
            const uUnitId = u?.unit?.unitId != null ? String(u.unit.unitId) : '';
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

        const normalizeUnitDisplay = (code: unknown): string => {
          if (!code) return '';
          const c = String(code).trim();
          if (!c) return '';

          // Common case in DB: `STAY_CABINS_D20` / `STAY_CABINS_A6` / `STAY_CABINS_BLUE_DUPLEX_D`
          if (c.startsWith('STAY_CABINS_')) {
            const withoutPrefix = c.replace(/^STAY_CABINS_/, '');
            return withoutPrefix.split('_').pop() || withoutPrefix;
          }

          // Fallback: show last underscore segment (keeps outputs short)
          return c.split('_').pop() || c;
        };

        const preferredUnitName = matchedUnit?.unit?.name;
        const unitDisplay =
          preferredUnitName && !String(preferredUnitName).startsWith('STAY_')
            ? String(preferredUnitName)
            : normalizeUnitDisplay(rawUnitCode);

        // Match your requested display format: product + "Unit: <code>" on next line.
        const displayName = unitDisplay
          ? `${productName}\nUnit: ${unitDisplay}`
          : productName;

        return {
          name: String(displayName),
          price: Number(it.unitPrice || 0),
          qty: Number(it.quantity || 1),
          taxPercent: taxPercentAll,
          subtotal: Number(it.itemTotal || 0),
        };
      });
    }

    const units = Array.isArray(bookingDetail?.units) ? bookingDetail.units : [];
    const total = Number(bookingDetail?.pricing?.subtotal || bookingDetail?.totalAmount || 0);
    const perUnit = units.length > 0 ? total / units.length : total;
    const taxAmount = Number(bookingDetail?.pricing?.taxAmount || 0);
    const taxPercent = total > 0 ? Number(((taxAmount / total) * 100).toFixed(2)) : 0;
    return units.map((u: any) => ({
      name: `${u.product?.name || 'Booking Item'}${u.unit?.name ? ` - ${u.unit.name}` : ''}`,
      price: Number((perUnit / Number(u.quantity || 1)).toFixed(2)),
      qty: Number(u.quantity || 1),
      taxPercent,
      subtotal: Number(perUnit.toFixed(2)),
    }));
  }
}
