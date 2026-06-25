import {
  AddCartChargesDto,
  AddCartItemDto,
  CartGuestInfoDto,
  CartLoginDto,
  CartRepo,
  CartShareDto,
  CartShareResponseDto,
  CartSharingGuestListItemDto,
  CreateCheckoutSessionDto,
  DeleteCartItemDto,
  DeleteCartShareDto,
  RestoreCartShareDto,
  UpdateCartItemDto,
  UpdateCartShareDto,
  VerifyCartShareDto,
  WinstonLogger,
  NotificationSendTypeEnum,
  buildCheckoutResumeUrl,
  buildPetFeeLineLabelFromTotal,
  getPetFeeAmount,
  getTaxAmount,
} from '@aoap/aoap-data-layer';
import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class CartService {
  private readonly context = CartService.name;

  constructor(
    private readonly cartRepo: CartRepo,
    private readonly config: ConfigService,
    private readonly logger: WinstonLogger,
  ) {}

  async addItemToCart(
    dto: AddCartItemDto,
    sessionTokenFromCookie?: string,
    guestIdFromJwt?: string,
  ) {
    const result = await this.cartRepo.addItemToCart(
      dto,
      sessionTokenFromCookie,
      guestIdFromJwt,
    );

    // Send notification if cart is shared and items were added
    // Check if cart is shared (has active sharing entries)
    if (dto.cartId) {
      const cart = await this.cartRepo.getCartById(dto.cartId);
      if (cart && cart.sharing && cart.sharing.length > 0) {
        const activeShares = cart.sharing.filter((s) => s.isActive);
        if (activeShares.length > 0) {
          // Get person who added items (from JWT or guest info)
          const addedByGuestId = guestIdFromJwt || dto.guestId;
          let addedByEmail = '';
          let addedByName = 'Someone';

          // Get cart owner info from cartGuestInfo
          let ownerEmail = '';
          let ownerName = 'Cart Owner';
          if (cart?.guestInfo && cart.guestInfo.length > 0) {
            const ownerInfo = cart.guestInfo[0];
            ownerEmail = ownerInfo.email || '';
            ownerName = ownerInfo.firstName || ownerInfo.email || ownerName;
          }

          // Try to get guest info for person who added items
          // Note: We can't directly access guestsRepo from CartService
          // So we'll use a simpler approach - if we have guestId, we can try to get from cartGuestInfo
          // For now, we'll use a generic name and let the notification work
          if (addedByGuestId && addedByGuestId === cart.guestId) {
            // If the person adding is the owner, use owner info
            addedByEmail = ownerEmail;
            addedByName = ownerName;
          } else {
            // For shared cart users, we might not have their email easily accessible
            // We'll use a generic name
            addedByName = 'A collaborator';
          }

          const notificationServiceUrl =
            this.config.get<string>('NOTIFICATION_URL') ||
            'http://localhost:9595';

          // Notify cart owner that items were added
          if (ownerEmail && addedByGuestId !== cart.guestId) {
            const ownerNotificationPayload = {
              to: [ownerEmail],
              type: 'EMAIL',
              subject: 'Items Added to Your Shared Cart',
              content: `
                <html>
                  <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                    <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                      <h2 style="color: #2c3e50;">Items Added to Your Shared Cart</h2>
                      <p>Hello {{ownerName}},</p>
                      <p>{{addedByName}} has added items to your shared cart.</p>
                      <p>You can view the updated cart to see the new items.</p>
                      <br>
                      <p>Best regards,<br>The AOAP Team</p>
                    </div>  
                  </body>
                </html>
              `,
              keywords: {
                ownerName: ownerName,
                addedByName: addedByName,
              },
            };

            this.logger.log(
              'Sending cart owner notification in background...',
              this.context,
              { ownerEmail },
            );

            axios
              .post(
                `${notificationServiceUrl}/api/notification/send`,
                ownerNotificationPayload,
                {
                  timeout: 10000,
                  headers: {
                    'Content-Type': 'application/json',
                  },
                },
              )
              .then((response) => {
                this.logger.log(
                  'Cart owner notification sent successfully',
                  this.context,
                  { ownerEmail, response: response.data },
                );
              })
              .catch((error: any) => {
                this.logger.error(
                  'Cart owner notification failed in background',
                  error.stack || error.message,
                  this.context,
                  {
                    ownerEmail,
                    url: `${notificationServiceUrl}/api/notification/send`,
                    status: error.response?.status,
                    errorMessage:
                      error.response?.data?.message || error.message,
                  },
                );
              });
          }

          // Notify person who added items (if they have email and it's not the owner)
          if (addedByEmail && addedByEmail !== ownerEmail) {
            const addedByNotificationPayload = {
              to: [addedByEmail],
              type: 'EMAIL',
              subject: 'Items Added to Cart',
              content: `
                <html>
                  <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                    <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                      <h2 style="color: #2c3e50;">Items Added Successfully</h2>
                      <p>Hello {{addedByName}},</p>
                      <p>You have successfully added items to the shared cart.</p>
                      <p>The cart owner ({{ownerName}}) has been notified.</p>
                      <br>
                      <p>Best regards,<br>The AOAP Team</p>
                    </div>
                  </body>
                </html>
              `,
              keywords: {
                addedByName: addedByName,
                ownerName: ownerName,
              },
            };

            this.logger.log(
              'Sending added-by notification in background...',
              this.context,
              { addedByEmail },
            );

            axios
              .post(
                `${notificationServiceUrl}/api/notification/send`,
                addedByNotificationPayload,
                {
                  timeout: 10000,
                  headers: {
                    'Content-Type': 'application/json',
                  },
                },
              )
              .then((response) => {
                this.logger.log(
                  'Added-by notification sent successfully',
                  this.context,
                  { addedByEmail, response: response.data },
                );
              })
              .catch((error: any) => {
                this.logger.error(
                  'Added-by notification failed in background',
                  error.stack || error.message,
                  this.context,
                  {
                    addedByEmail,
                    url: `${notificationServiceUrl}/api/notification/send`,
                    status: error.response?.status,
                    errorMessage:
                      error.response?.data?.message || error.message,
                  },
                );
              });
          }
        }
      }
    }

    return result;
  }

  async addGuestInfo(dto: CartGuestInfoDto) {
    // If guestId is provided, we allow updating without blocking on cart_guest_info duplicates.
    const guestId = dto.guestId;
    if (
      (!guestId || String(guestId).trim().length === 0) &&
      dto.cartId &&
      dto.email &&
      dto.phone
    ) {
      try {
        const cart = await this.cartRepo.getCartById(dto.cartId);

        if (cart?.guestInfo && cart.guestInfo.length > 0) {
          const normalizedEmail = dto.email.trim().toLowerCase();
          const normalizedPhone = dto.phone.trim();

          // Check for existing email
          const existingEmail = cart.guestInfo.find(
            (info) =>
              info.isActive === true &&
              info.email?.toLowerCase() === normalizedEmail,
          );

          // Check for existing phone
          const existingPhone = cart.guestInfo.find(
            (info) =>
              info.isActive === true && info.phone?.trim() === normalizedPhone,
          );

          // Return specific error messages
          if (existingEmail && existingPhone) {
            this.logger.warn(
              `Cart guest info already exists (email+mobile). Reusing and updating cart guest info (cartId=${dto.cartId}).`,
            );
          } else if (existingEmail) {
            this.logger.warn(
              `Cart guest info already exists for email. Reusing and updating cart guest info (cartId=${dto.cartId}).`,
            );
          } else if (existingPhone) {
            this.logger.warn(
              `Cart guest info already exists for mobile. Reusing and updating cart guest info (cartId=${dto.cartId}).`,
            );
          }
        }
      } catch (error) {
        // If it's a ConflictException, re-throw it
        if (error instanceof ConflictException) {
          throw error;
        }
        // If cart not found, continue with normal flow (will throw error in addGuestInfo)
        // This allows the error to be handled by the repository method
      }
    }

    const result = await this.cartRepo.addGuestInfo(dto);

    // Send notification to guest confirming their info has been added
    if (dto.email) {
      try {
        await this.cartRepo.refreshCartPricing(dto.cartId);
      } catch (error) {
        this.logger.warn(
          `Unable to refresh cart pricing before guest-info email (cartId=${dto.cartId}): ${error instanceof Error ? error.message : String(error)}`,
          this.context,
        );
      }

      let cartSnapshot: any = null;
      try {
        cartSnapshot = await this.cartRepo.getCartById(dto.cartId);
      } catch (error) {
        this.logger.warn(
          `Unable to load cart snapshot for guest-info email (cartId=${dto.cartId})`,
          this.context,
        );
      }
      const cartItems = Array.isArray(cartSnapshot?.items)
        ? cartSnapshot.items.filter((item: any) => item?.isActive !== false)
        : [];
      const firstItem = cartItems[0];
      let adults = 0;
      let children = 0;
      let pets = 0;
      for (const item of cartItems) {
        const a = item?.attribute || {};
        const itemAdults =
          Number(a.adult ?? 0) || Number(item?.guestsCount ?? 0) || 0;
        adults += itemAdults;
        children += Number(a.child ?? 0);
        pets += Number(a.pet ?? 0);
      }
      if (adults === 0 && cartItems.length > 0) {
        adults = 1;
      }

      const notificationServiceUrl =
        this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

      const directionsUrl =
        this.config.get<string>('AOAP_DIRECTIONS_URL') ||
        'https://www.google.com/maps/search/?api=1&query=Americas+Outdoor+Adventure+Park+Jay+OK';
      const stripeCheckoutUrl = buildCheckoutResumeUrl(
        {
          startDate: firstItem?.startDate,
          endDate: firstItem?.endDate,
          cartId: dto.cartId,
          adults,
          children,
          pets,
        },
        undefined,
        this.config,
      );
      const pricing = cartSnapshot?.pricing?.[0] || {};
      const cartSummary = cartSnapshot?.summary || {};

      // Use date-only parsing to avoid timezone shift in email rendering.
      const formatCartDate = (dateValue: unknown): string => {
        if (!dateValue) return 'TBD';
        const raw = String(dateValue).trim();
        const dateOnly = raw.includes('T') ? raw.split('T')[0] : raw;
        const parts = dateOnly.split('-');
        if (parts.length === 3) {
          const year = Number(parts[0]);
          const monthIndex = Number(parts[1]) - 1;
          const day = Number(parts[2]);
          const utcDate = new Date(Date.UTC(year, monthIndex, day));
          return utcDate.toLocaleDateString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            timeZone: 'UTC',
          });
        }

        const fallback = new Date(raw);
        if (Number.isNaN(fallback.getTime())) return 'TBD';
        return fallback.toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        });
      };

      const checkInDate = formatCartDate(firstItem?.startDate);
      const checkOutDate = formatCartDate(firstItem?.endDate);
      const stayNights = Number(firstItem?.stayNights || 0);
      const roomCount = cartItems.length || 1;
      const roomCharges = Number(
        pricing?.subtotal ?? cartSummary?.subTotalAmount ?? 0,
      );
      const petFee = getPetFeeAmount(pricing, cartSummary);
      const memberDiscount = Number(pricing?.discountAmount || 0);
      const cleaningFee = Number(pricing?.serviceFee || 0);
      const taxAmount = getTaxAmount(pricing, cartSummary);
      const totalCharged = Number(
        pricing?.totalAmount ?? cartSummary?.totalAmount ?? 0,
      );
      const currency = pricing?.currency || 'USD';
      const currencySymbol = currency === 'USD' ? '$' : `${currency} `;
      const supportPhone = this.config.get<string>('SUPPORT_PHONE_NO') || '';

      const escapeHtmlText = (value: unknown) =>
        String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const guestFullName = [dto.firstName, dto.lastName]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(' ');
      const addressParts = [
        dto.addressLine1,
        dto.addressLine2,
        [dto.city, dto.state].filter(Boolean).join(', '),
        dto.postalCode,
        dto.country,
      ]
        .map((s) => String(s || '').trim())
        .filter(Boolean);
      const addressLine =
        addressParts.length > 0 ? addressParts.join(', ') : '';
      const guestDetailsRows: string[] = [];
      if (guestFullName) {
        guestDetailsRows.push(
          `<tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:11px; color:#9ca3af; text-transform:uppercase; width:32%;">Name</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px; font-weight:600; color:#222;">${escapeHtmlText(guestFullName)}</td></tr>`,
        );
      }
      guestDetailsRows.push(
        `<tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:11px; color:#9ca3af; text-transform:uppercase;">Email</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px; font-weight:600; color:#222;">${escapeHtmlText(dto.email)}</td></tr>`,
        `<tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:11px; color:#9ca3af; text-transform:uppercase;">Phone</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px; font-weight:600; color:#222;">${escapeHtmlText(dto.phone)}</td></tr>`,
      );
      if (addressLine) {
        guestDetailsRows.push(
          `<tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:11px; color:#9ca3af; text-transform:uppercase; vertical-align:top;">Address</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px; font-weight:600; color:#222; line-height:1.4;">${escapeHtmlText(addressLine)}</td></tr>`,
        );
      }
      if (dto.dob) {
        guestDetailsRows.push(
          `<tr><td style="padding:6px 0; font-size:11px; color:#9ca3af; text-transform:uppercase;">Date of birth</td><td style="padding:6px 0; font-size:13px; font-weight:600; color:#222;">${escapeHtmlText(dto.dob)}</td></tr>`,
        );
      }
      const guestDetailsHtml = `<div style="border: 1px solid #ececec; border-radius: 6px; padding: 12px 14px; margin-bottom: 12px;">
                <p style="margin: 0 0 8px 0; font-size: 9px; letter-spacing: .9px; color: #a3a3a3; text-transform: uppercase;">Guest details on file</p>
                <table style="width: 100%; border-collapse: collapse;">${guestDetailsRows.join('')}</table>
              </div>`;

      const stayDatesBannerHtml =
        cartItems.length > 1
          ? ''
          : `<div style="border: 1px solid #ececec; border-radius: 6px; padding: 11px 12px; margin-bottom: 9px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                <tr>
                  <td style="width: 44%; padding: 0 6px 0 0; vertical-align: top;">
                    <p style="margin: 0; font-size: 9px; color: #9ca3af; text-transform: uppercase;">Check-in</p>
                    <p style="margin: 4px 0 0 0; font-size: 18px; font-weight: 700; color: #222;">${checkInDate}</p>
                  </td>
                  <td style="width: 12%; text-align:center; vertical-align: middle;">
                    <span style="display:inline-block; background:#f5a623; color:#fff; font-size:10px; font-weight:700; padding:4px 8px; border-radius:999px;">${stayNights} nights</span>
                  </td>
                  <td style="width: 44%; padding: 0 0 0 6px; text-align: right; vertical-align: top;">
                    <p style="margin: 0; font-size: 9px; color: #9ca3af; text-transform: uppercase;">Check-out</p>
                    <p style="margin: 4px 0 0 0; font-size: 18px; font-weight: 700; color: #222;">${checkOutDate}</p>
                  </td>
                </tr>
              </table>
            </div>`;

      const accommodationsListHtml = (() => {
        if (cartItems.length === 0) {
          return '<p style="margin:0 0 10px 0; font-size: 12px; color: #7a7a7a;">No accommodation line items in this cart.</p>';
        }
        return cartItems
          .map((item: any, index: number) => {
            const title = escapeHtmlText(item?.productName || 'Accommodation');
            const address = escapeHtmlText(
              item?.productDescription || "America's Outdoor Adventure Park",
            );
            const unit = escapeHtmlText(
              item?.unitName || item?.unitCode || 'Unit',
            );
            const imageRaw = String(item?.productImage || '');
            const imageSrc = escapeHtmlText(imageRaw);
            const itemCheckIn = formatCartDate(item?.startDate);
            const itemCheckOut = formatCartDate(item?.endDate);
            const itemNights = Number(item?.stayNights || 0);
            const attr = item?.attribute || {};
            const itemAdults =
              Number(attr.adult ?? 0) || Number(item?.guestsCount ?? 0) || 0;
            const itemChildren = Number(attr.child ?? 0);
            const itemPets = Number(attr.pet ?? 0);
            const guestBreakdown = `${itemAdults} Adult${itemAdults === 1 ? '' : 's'} · ${itemChildren} Child${itemChildren === 1 ? '' : 'ren'} · ${itemPets} Pet${itemPets === 1 ? '' : 's'}`;
            const ordinal =
              cartItems.length > 1
                ? `<span style="font-size:12px; font-weight:600; color:#9ca3af;">(${index + 1} of ${cartItems.length}) </span>`
                : '';
            return `<table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 10px;">
              <tr>
                <td style="width: 88px; vertical-align: top;"><img src="${imageSrc}" alt="Accommodation" style="width: 78px; height: 54px; object-fit: cover; border:1px solid #ececec; border-radius: 2px;" /></td>
                <td style="vertical-align: top;">
                  <p style="margin: 0; font-size: 20px; font-weight: 700; color: #2a2a2a; line-height:1.1;">${ordinal}${title}</p>
                  <p style="margin: 4px 0 0 0; font-size: 11px; color: #6b6b6b; line-height:1.35;">Check-in ${itemCheckIn} · Check-out ${itemCheckOut} · ${itemNights} night(s) · ${escapeHtmlText(guestBreakdown)}</p>
                  <p style="margin: 3px 0 0 0; font-size: 11px; color: #8b8b8b; line-height:1.35;">${address}</p>
                  <p style="margin: 5px 0 0 0; font-size: 11px; font-weight: 700; color: #f5a623; text-transform: uppercase;">UNIT : ${unit}</p>
                </td>
              </tr>
            </table>`;
          })
          .join('');
      })();

      if (!cartSnapshot?.sessionToken) {
        this.logger.warn(
          `Cart session token missing for cart ${dto.cartId}. Sending direct cart URL in email CTA.`,
          this.context,
        );
      }
      const formatMoney = (value: number) =>
        Number(value || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      const roomChargesFmt = formatMoney(roomCharges);
      const petFeeFmt = formatMoney(petFee);
      const memberDiscountFmt = formatMoney(memberDiscount);
      const cleaningFeeFmt = formatMoney(cleaningFee);
      const taxAmountFmt = formatMoney(taxAmount);
      const totalChargedFmt = formatMoney(totalCharged);
      const petFeeLabel = buildPetFeeLineLabelFromTotal(cartItems, petFee);
      const showPetFeeRow = petFee > 0 || pets > 0;
      const petFeeRowHtml = showPetFeeRow
        ? `<tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px;">${escapeHtmlText(petFeeLabel)}</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; text-align:right; font-size:13px;">${escapeHtmlText(currencySymbol)}${escapeHtmlText(petFeeFmt)}</td></tr>`
        : '';

      const staySubjectSuffix =
        roomCount <= 0
          ? ''
          : roomCount === 1
            ? ' · 1 accommodation'
            : ` · ${roomCount} accommodations`;
      const emailSubject = `Guest Information Added to Cart${staySubjectSuffix}`;

      const emailContent = `
        <html>
          <body style="font-family: Arial, sans-serif; background-color: #efefef; margin: 0; padding: 16px; color: #2d2d2d;">
            <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e7e7e7;">
              <div style="padding: 18px 22px;">
                <p style="margin: 0 0 8px 0; font-size: 9px; letter-spacing: .9px; color: #a3a3a3; text-transform: uppercase;">Guest information</p>
                <h1 style="margin: 0; font-size: 47px; line-height: 1.03; font-weight: 700; color: #2b2b2b;">Guest details<br/>were <span style="color:#f5a623; font-style: italic;">saved.</span></h1>
                <p style="margin: 11px 0 16px 0; font-size: 12px; color: #7a7a7a; line-height: 1.45;">Hello {{firstName}}, your guest details were added successfully. Please review your selections and complete payment.</p>

                {{guestDetailsHtml}}

                {{stayDatesBannerHtml}}

                <p style="margin: 0 0 8px 0; font-size: 9px; letter-spacing: .9px; color: #a3a3a3; text-transform: uppercase;">Your accommodation</p>
                {{accommodationsListHtml}}

                <div style="border: 1px solid #ececec; border-radius: 6px; padding: 10px 12px; margin-bottom: 14px;">
                  <table style="width: 100%; border-collapse: collapse;">
                    <tr>
                      <td style="width:33.33%; border-right:1px solid #efefef;">
                        <p style="margin:0; font-size:9px; color:#9ca3af; text-transform:uppercase;">Adults</p>
                        <p style="margin:3px 0 0 0; font-size:14px; font-weight:700;">{{adults}}</p>
                      </td>
                      <td style="width:33.33%; padding-left:10px; border-right:1px solid #efefef;">
                        <p style="margin:0; font-size:9px; color:#9ca3af; text-transform:uppercase;">Children</p>
                        <p style="margin:3px 0 0 0; font-size:14px; font-weight:700;">{{children}}</p>
                      </td>
                      <td style="width:33.33%; padding-left:10px;">
                        <p style="margin:0; font-size:9px; color:#9ca3af; text-transform:uppercase;">Pets</p>
                        <p style="margin:3px 0 0 0; font-size:14px; font-weight:700;">{{pets}}</p>
                      </td>
                    </tr>
                  </table>
                </div>

                <p style="margin: 0 0 8px 0; font-size: 9px; letter-spacing: .9px; color: #a3a3a3; text-transform: uppercase;">Booking summary</p>
                <table style="width:100%; border-collapse: collapse; margin-bottom: 12px;">
                  <tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px;">Room Charge (${stayNights} night${stayNights === 1 ? '' : 's'})</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; text-align:right; font-size:13px;">{{currencySymbol}}{{roomCharges}}</td></tr>
                  ${petFeeRowHtml}
                  <tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px;">Member Discount</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; text-align:right; font-size:13px; color:#22c55e;">-{{currencySymbol}}{{memberDiscount}}</td></tr>
                  <tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px;">Cleaning Fee</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; text-align:right; font-size:13px;">{{currencySymbol}}{{cleaningFee}}</td></tr>
                  <tr><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; font-size:13px;">Taxes</td><td style="padding:6px 0; border-bottom:1px solid #f0f0f0; text-align:right; font-size:13px;">{{currencySymbol}}{{taxAmount}}</td></tr>
                  <tr><td style="padding:10px 0 0 0; font-size:28px; font-weight:700;">Total Charged</td><td style="padding:10px 0 0 0; text-align:right; font-size:30px; font-weight:700;">{{currencySymbol}}{{totalCharged}}</td></tr>
                </table>

                <div style="background:#f9f6ef; border-left:4px solid #f5a623; padding:10px 12px; margin: 8px 0 14px 0;">
                  <table style="width:100%; border-collapse:collapse;">
                    <tr>
                      <td style="font-size:13px; color:#5b5b5b;"><strong>Questions about your stay?</strong><br/><span style="font-size:12px;">For early check-in, amenities, or special requests</span></td>
                    <td style="text-align:right; color:#f5a623; font-size:12px; font-weight:700;">{{supportPhone}}</td>
                    </tr>
                  </table>
                </div>

                <table style="width:100%; border-collapse:collapse;">
                  <tr>
                    <td style="padding-right:6px;"><a href="{{stripeCheckoutUrl}}" style="display:block; text-align:center; background:#f5a623; color:#fff; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:.3px; padding:10px 8px;">MANAGE CART</a></td>
                    <td style="padding-left:6px;"><a href="{{directionsUrl}}" style="display:block; text-align:center; background:#f2f2f2; color:#7a7a7a; text-decoration:none; font-size:11px; font-weight:700; letter-spacing:.3px; padding:10px 8px; border:1px solid #e5e5e5;">GET DIRECTIONS</a></td>
                  </tr>
                </table>
              </div>
            </div>
          </body>
        </html>
      `;

      const notificationPayload = {
        to: [dto.email],
        type: 'EMAIL',
        subject: emailSubject,
        content: emailContent,
        keywords: {
          firstName: dto.firstName,
          guestDetailsHtml,
          stayDatesBannerHtml,
          accommodationsListHtml,
          adults: String(adults || 0),
          children: String(children || 0),
          pets: String(pets || 0),
          roomCharges: roomChargesFmt,
          petFee: petFeeFmt,
          memberDiscount: memberDiscountFmt,
          cleaningFee: cleaningFeeFmt,
          taxAmount: taxAmountFmt,
          totalCharged: totalChargedFmt,
          currencySymbol,
          supportPhone,
          stripeCheckoutUrl,
          directionsUrl,
        },
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.CLIENT,
      };

      this.logger.log(
        'Sending guest info notification in background...',
        this.context,
        { email: dto.email },
      );

      // Fire and forget - send notification in background
      axios
        .post(
          `${notificationServiceUrl}/api/notification/send`,
          notificationPayload,
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        )
        .then((response) => {
          this.logger.log(
            'Guest info notification sent successfully',
            this.context,
            { email: dto.email, response: response.data },
          );
        })
        .catch((error: any) => {
          const errorCode = error.code || error.response?.status;
          const isConnectionError =
            errorCode === 'ECONNREFUSED' ||
            errorCode === 'ETIMEDOUT' ||
            errorCode === 'ENOTFOUND' ||
            errorCode === 'ECONNABORTED';

          let errorMessage = '';
          if (errorCode === 'ECONNABORTED') {
            errorMessage = `Notification service timeout after 10 seconds. The service at ${notificationServiceUrl} may be slow or not responding.`;
          } else if (isConnectionError) {
            errorMessage = `Notification service unavailable at ${notificationServiceUrl}. Please ensure the notification service is running.`;
          } else {
            errorMessage =
              error.response?.data?.message || error.message || 'Unknown error';
          }

          this.logger.error(
            'Guest info notification failed in background',
            error.stack || error.message,
            this.context,
            {
              email: dto.email,
              url: `${notificationServiceUrl}/api/notification/send`,
              status: error.response?.status,
              statusText: error.response?.statusText,
              errorMessage: errorMessage,
              errorCode: errorCode,
              suggestion: isConnectionError
                ? errorCode === 'ECONNABORTED'
                  ? 'Notification service is taking too long to respond. Check if the service is running and healthy on port 9595.'
                  : 'Make sure notification service is running on port 9595'
                : undefined,
            },
          );
        });
    }

    return result;
  }

  async loginInCart(dto: CartLoginDto) {
    return await this.cartRepo.loginInCart(dto);
  }

  async addCharges(dto: AddCartChargesDto) {
    return await this.cartRepo.addCharges(dto);
  }

  async createCheckoutSession(dto: CreateCheckoutSessionDto) {
    return await this.cartRepo.createCheckoutSession(dto);
  }

  async getCartById(
    cartId: string,
    options?: { includeCheckedOutCarts?: boolean },
  ) {
    return await this.cartRepo.getCartById(cartId, options);
  }

  async getCartItemCount(cartId: string, sessionToken: string) {
    const data = await this.cartRepo.getCartItemCount(cartId, sessionToken);
    return {
      status: true,
      message: 'Cart item count retrieved successfully.',
      data,
    };
  }

  async getCartUnitAvailability(cartId: string) {
    const data = await this.cartRepo.getCartUnitAvailability(cartId);
    return {
      status: true,
      message: 'Cart unit availability checked successfully.',
      data,
    };
  }

  async getCartPricingComparison(cartId: string) {
    const data = await this.cartRepo.getCartPricingComparison(cartId);
    return {
      status: true,
      message: 'Cart pricing comparison retrieved successfully.',
      data,
    };
  }

  async listCartShareInvites(
    cartId: string,
    guestId: string,
    options?: { shareFilter?: 'all' | 'active' | 'inactive' },
  ): Promise<CartSharingGuestListItemDto[]> {
    return await this.cartRepo.listCartShareInvitesByOwner(
      cartId,
      guestId,
      options,
    );
  }

  async updateCartItem(dto: UpdateCartItemDto) {
    return await this.cartRepo.updateCartItem(dto);
  }

  async deleteCartItem(dto: DeleteCartItemDto) {
    return await this.cartRepo.deleteCartItem(dto);
  }

  async shareCart(dto: CartShareDto): Promise<CartShareResponseDto> {
    const result = await this.cartRepo.shareCart(dto);

    // Send notification to invited emails in background
    const notificationServiceUrl =
      this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

    // Normalize emails to array
    const emails: string[] = Array.isArray(dto.email) ? dto.email : [dto.email];

    // Get cart owner info for notification
    // We need to get cart with guest relation, but getCartById doesn't include it
    // So we'll use a default name and get owner email from cartGuestInfo if available
    const cart = await this.cartRepo.getCartById(dto.cartId);
    let ownerName = 'the cart owner';
    if (cart?.guestInfo && cart.guestInfo.length > 0) {
      const ownerInfo = cart.guestInfo[0];
      ownerName = ownerInfo.firstName || ownerInfo.email || ownerName;
    }

    // Send notification to each invited email
    for (const email of emails) {
      // Get share code for this email
      let shareCode = '';
      if (Array.isArray(result.shares)) {
        shareCode =
          result.shares.find((s) => s.email === email)?.cartShareCode || '';
      } else {
        // For single email, we need to get the share code from the result
        // The result might have cartShareCode directly, or we can query it
        // For now, we'll leave it empty if not found in shares array
        shareCode = '';
      }

      const notificationPayload = {
        to: [email],
        type: 'EMAIL',
        subject: 'Cart Shared with You',
        content: `
          <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
              <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Cart Shared with You</h2>
                <p>Hello,</p>
                <p>{{ownerName}} has shared a cart with you. You can now view and {{permission}} the cart items.</p>
                <p style="margin: 20px 0;">
                  <a href="{{shareUrl}}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">Access Shared Cart</a>
                </p>
                ${shareCode ? `<p><strong>Share Code:</strong> {{shareCode}}</p><p>Use this code along with your email to access the cart.</p>` : ''}
                <br>
                <p>Best regards,<br>The AOAP Team</p>
              </div>
            </body>
          </html>
        `,
        keywords: {
          ownerName: ownerName,
          permission: dto.permissions === 'EDITOR' ? 'edit' : 'view',
          shareUrl: result.shareUrl,
          shareCode: shareCode,
        },
      };

      this.logger.log(
        'Sending cart share notification in background...',
        this.context,
        { email },
      );

      // Fire and forget - send notification in background
      axios
        .post(
          `${notificationServiceUrl}/api/notification/send`,
          notificationPayload,
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        )
        .then((response) => {
          this.logger.log(
            'Cart share notification sent successfully',
            this.context,
            { email, response: response.data },
          );
        })
        .catch((error: any) => {
          const errorCode = error.code || error.response?.status;
          const isConnectionError =
            errorCode === 'ECONNREFUSED' ||
            errorCode === 'ETIMEDOUT' ||
            errorCode === 'ENOTFOUND';

          const errorMessage = isConnectionError
            ? `Notification service unavailable at ${notificationServiceUrl}. Please ensure the notification service is running.`
            : error.response?.data?.message || error.message || 'Unknown error';

          this.logger.error(
            'Cart share notification failed in background',
            error.stack || error.message,
            this.context,
            {
              email,
              url: `${notificationServiceUrl}/api/notification/send`,
              status: error.response?.status,
              statusText: error.response?.statusText,
              errorMessage: errorMessage,
              errorCode: errorCode,
            },
          );
        });
    }

    return result;
  }

  async getSharedCart(cartShareCode: string, cartId: string) {
    return await this.cartRepo.getSharedCart(cartShareCode, cartId);
  }

  async updateCartShare(
    dto: UpdateCartShareDto,
  ): Promise<CartShareResponseDto> {
    const result = await this.cartRepo.updateCartShare(dto);

    // Send notification to the shared email about permission update
    if (result.shared && typeof result.shared === 'string') {
      const notificationServiceUrl =
        this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

      // Get cart info to get owner details
      // First, get the share record to get cartId, then get cart with guest info
      let ownerName = 'the cart owner';
      try {
        const share = await this.cartRepo['cartSharingRepo']?.findOne({
          where: { cartShareId: dto.cartShareId },
        });

        if (share?.cartId) {
          // Get cart with guest relation to get owner name
          const cartWithGuest = await this.cartRepo['cartSessionRepo']?.findOne(
            {
              where: { cartId: share.cartId },
              relations: ['guest', 'guest.profile'],
            },
          );

          if (cartWithGuest?.guest?.profile?.firstName) {
            ownerName = cartWithGuest.guest.profile.firstName;
          } else if (cartWithGuest?.guest?.email) {
            ownerName = cartWithGuest.guest.email;
          }
        }
      } catch (error) {
        // If we can't get owner info, use generic name
        this.logger.warn(
          'Could not fetch cart owner info for notification',
          this.context,
          { cartShareId: dto.cartShareId },
        );
      }

      const notificationPayload = {
        to: [result.shared],
        type: 'EMAIL',
        subject: 'Cart Share Permissions Updated',
        content: `
          <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
              <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Cart Share Permissions Updated</h2>
                <p>Hello,</p>
                <p>{{ownerName}} has updated your access permissions for the shared cart.</p>
                <p><strong>New Permission Level:</strong> {{permission}}</p>
                <p>{{permissionDescription}}</p>
                <p style="margin: 20px 0;">
                  <a href="{{shareUrl}}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">Access Shared Cart</a>
                </p>
                <br>
                <p>Best regards,<br>The AOAP Team</p>
              </div>
            </body>
          </html>
        `,
        keywords: {
          ownerName: ownerName,
          permission: result.permission,
          permissionDescription:
            result.permission === 'EDITOR'
              ? 'You can now view and edit the cart items.'
              : 'You can view the cart items.',
          shareUrl: result.shareUrl,
        },
      };

      this.logger.log(
        'Sending cart share update notification in background...',
        this.context,
        { email: result.shared },
      );

      // Fire and forget - send notification in background
      axios
        .post(
          `${notificationServiceUrl}/api/notification/send`,
          notificationPayload,
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        )
        .then((response) => {
          this.logger.log(
            'Cart share update notification sent successfully',
            this.context,
            { email: result.shared, response: response.data },
          );
        })
        .catch((error: any) => {
          const errorCode = error.code || error.response?.status;
          const isConnectionError =
            errorCode === 'ECONNREFUSED' ||
            errorCode === 'ETIMEDOUT' ||
            errorCode === 'ENOTFOUND' ||
            errorCode === 'ECONNABORTED';

          let errorMessage = '';
          if (errorCode === 'ECONNABORTED') {
            errorMessage = `Notification service timeout after 10 seconds. The service at ${notificationServiceUrl} may be slow or not responding.`;
          } else if (isConnectionError) {
            errorMessage = `Notification service unavailable at ${notificationServiceUrl}. Please ensure the notification service is running.`;
          } else {
            errorMessage =
              error.response?.data?.message || error.message || 'Unknown error';
          }

          this.logger.error(
            'Cart share update notification failed in background',
            error.stack || error.message,
            this.context,
            {
              email: result.shared,
              url: `${notificationServiceUrl}/api/notification/send`,
              status: error.response?.status,
              statusText: error.response?.statusText,
              errorMessage: errorMessage,
              errorCode: errorCode,
              suggestion: isConnectionError
                ? errorCode === 'ECONNABORTED'
                  ? 'Notification service is taking too long to respond. Check if the service is running and healthy on port 9595.'
                  : 'Make sure notification service is running on port 9595'
                : undefined,
            },
          );
        });
    }

    return result;
  }

  async validateCartFromUrl(encryptedCartId: string) {
    return await this.cartRepo.validateCartFromUrl(encryptedCartId);
  }

  async verifyCartShare(encryptedCartId: string, dto: VerifyCartShareDto) {
    return await this.cartRepo.verifyCartShare(encryptedCartId, dto);
  }

  async verifyCartShareByCode(
    cartShareCode: string,
    cartId: string,
    email: string,
  ) {
    return await this.cartRepo.verifyCartShareByCode(
      cartShareCode,
      cartId,
      email,
    );
  }

  async deleteCartShare(dto: DeleteCartShareDto) {
    // Get share record before deleting to get email and cart info for notification
    let removedEmail = '';
    let ownerName = 'the cart owner';

    try {
      const share = await this.cartRepo['cartSharingRepo']?.findOne({
        where: { cartShareId: dto.cartShareId },
      });

      if (share) {
        removedEmail = share.email || '';

        // Get cart owner info
        if (share.cartId) {
          const cartWithGuest = await this.cartRepo['cartSessionRepo']?.findOne(
            {
              where: { cartId: share.cartId },
              relations: ['guest', 'guest.profile'],
            },
          );

          if (cartWithGuest?.guest?.profile?.firstName) {
            ownerName = cartWithGuest.guest.profile.firstName;
          } else if (cartWithGuest?.guest?.email) {
            ownerName = cartWithGuest.guest.email;
          }
        }
      }
    } catch (error) {
      this.logger.warn(
        'Could not fetch share info for notification before delete',
        this.context,
        { cartShareId: dto.cartShareId },
      );
    }

    // Delete the share
    const result = await this.cartRepo.deleteCartShare(dto);

    // Send notification to the removed person
    if (removedEmail) {
      const notificationServiceUrl =
        this.config.get<string>('NOTIFICATION_URL') || 'http://localhost:9595';

      const notificationPayload = {
        to: [removedEmail],
        type: 'EMAIL',
        subject: 'You Are No Longer Part of This Cart',
        content: `
          <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
              <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Cart Access Removed</h2>
                <p>Hello,</p>
                <p>You are no longer part of the shared cart. {{ownerName}} has removed your access to the cart.</p>
                <p>If you have any questions about this change, please contact {{ownerName}}.</p>
                <br>
                <p>Best regards,<br>The AOAP Team</p>
              </div>  
            </body>
          </html>
        `,
        keywords: {
          ownerName: ownerName,
        },
      };

      this.logger.log(
        'Sending cart share deletion notification in background...',
        this.context,
        { email: removedEmail },
      );

      // Fire and forget - send notification in background
      axios
        .post(
          `${notificationServiceUrl}/api/notification/send`,
          notificationPayload,
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        )
        .then((response) => {
          this.logger.log(
            'Cart share deletion notification sent successfully',
            this.context,
            { email: removedEmail, response: response.data },
          );
        })
        .catch((error: any) => {
          const errorCode = error.code || error.response?.status;
          const isConnectionError =
            errorCode === 'ECONNREFUSED' ||
            errorCode === 'ETIMEDOUT' ||
            errorCode === 'ENOTFOUND' ||
            errorCode === 'ECONNABORTED';

          let errorMessage = '';
          if (errorCode === 'ECONNABORTED') {
            errorMessage = `Notification service timeout after 10 seconds. The service at ${notificationServiceUrl} may be slow or not responding.`;
          } else if (isConnectionError) {
            errorMessage = `Notification service unavailable at ${notificationServiceUrl}. Please ensure the notification service is running.`;
          } else {
            errorMessage =
              error.response?.data?.message || error.message || 'Unknown error';
          }

          this.logger.error(
            'Cart share deletion notification failed in background',
            error.stack || error.message,
            this.context,
            {
              email: removedEmail,
              url: `${notificationServiceUrl}/api/notification/send`,
              status: error.response?.status,
              statusText: error.response?.statusText,
              errorMessage: errorMessage,
              errorCode: errorCode,
              suggestion: isConnectionError
                ? errorCode === 'ECONNABORTED'
                  ? 'Notification service is taking too long to respond. Check if the service is running and healthy on port 9595.'
                  : 'Make sure notification service is running on port 9595'
                : undefined,
            },
          );
        });
    }

    return result;
  }

  async restoreCartShare(dto: RestoreCartShareDto) {
    return await this.cartRepo.restoreCartShare(dto);
  }
}
