import {
  BookingTestimonial,
  BookingTestimonialsRepo,
  BookingsRepo,
  BookingTestimonialListFilterDto,
  CreateBookingTestimonialDto,
  GuestsRepo,
  NotificationSendTypeEnum,
  UpdateBookingTestimonialDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class BookingTestimonialService {
  private readonly context = BookingTestimonialService.name;
  private readonly notificationServiceUrl: string;
  private readonly testimonialAdminEmail: string;

  constructor(
    private readonly testimonialRepo: BookingTestimonialsRepo,
    private readonly bookingsRepo: BookingsRepo,
    private readonly guestsRepo: GuestsRepo,
    private readonly configService: ConfigService,
    private readonly logger: WinstonLogger,
  ) {
    this.notificationServiceUrl =
      this.configService.get<string>('NOTIFICATION_URL') || '';
    this.testimonialAdminEmail =
      this.configService.get<string>('ADMIN_EMAIL') || '';
  }

  async create(
    dto: CreateBookingTestimonialDto,
    actorName?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Creating testimonial', this.context, {
      bookingId: dto.bookingId,
      guestId: dto.guestId,
      actorName,
    });
    const guestActorName = await this.resolveGuestActorName(dto.guestId);
    const finalActorName = guestActorName || actorName || 'system';
    const created = await this.testimonialRepo.create(dto, finalActorName);

    // fire-and-forget notifications (should not fail API)
    this.sendNotifications(created, 'CREATED').catch((error) =>
      this.logger.error(
        'Failed to send testimonial create notifications',
        error instanceof Error ? error.stack : String(error),
        this.context,
      ),
    );

    return created;
  }

  async findAll(filters: BookingTestimonialListFilterDto) {
    this.logger.log('Fetching testimonial list', this.context, { filters });
    return this.testimonialRepo.findAll(filters);
  }

  async findOne(testimonialId: string): Promise<BookingTestimonial> {
    this.logger.log('Fetching testimonial', this.context, { testimonialId });
    return this.testimonialRepo.findOne(testimonialId);
  }

  async update(
    testimonialId: string,
    dto: UpdateBookingTestimonialDto,
    actorName?: string,
  ): Promise<BookingTestimonial> {
    this.logger.log('Updating testimonial', this.context, {
      testimonialId,
      actorName,
    });
    const existing = await this.testimonialRepo.findOne(testimonialId);
    const guestIdForActor = String(
      dto.guestId || existing?.guestId || '',
    ).trim();
    const guestActorName = await this.resolveGuestActorName(guestIdForActor);
    const finalActorName = guestActorName || actorName || 'system';
    const updated = await this.testimonialRepo.update(
      testimonialId,
      dto,
      finalActorName,
    );

    // fire-and-forget notifications (should not fail API)
    this.sendNotifications(updated, 'UPDATED').catch((error) =>
      this.logger.error(
        'Failed to send testimonial update notifications',
        error instanceof Error ? error.stack : String(error),
        this.context,
      ),
    );

    return updated;
  }

  async remove(testimonialId: string): Promise<void> {
    this.logger.log('Removing testimonial', this.context, { testimonialId });
    return this.testimonialRepo.remove(testimonialId);
  }

  private async sendNotifications(
    testimonial: BookingTestimonial,
    action: 'CREATED' | 'UPDATED',
  ): Promise<void> {
    const guest = await this.guestsRepo.validateUserById(
      String(testimonial.guestId),
    );
    const guestEmail = String((guest as any)?.email || '').trim();
    const guestPhone = String((guest as any)?.mobile || '').trim();
    const guestName =
      String((guest as any)?.profile?.firstName || '').trim() ||
      String((guest as any)?.name || '').trim() ||
      'Guest';

    await Promise.all([
      this.sendAdminNotification(
        testimonial,
        action,
        guestEmail,
        guestPhone,
        guestName,
      ),
      this.sendClientThankYou(testimonial, action, guestEmail, guestName),
    ]);
  }

  private async sendAdminNotification(
    testimonial: BookingTestimonial,
    action: 'CREATED' | 'UPDATED',
    guestEmail: string,
    guestPhone: string,
    guestName: string,
  ): Promise<void> {
    if (!this.notificationServiceUrl || !this.testimonialAdminEmail) return;
    const actionLabel = action === 'CREATED' ? 'Created' : 'Updated';
    const bookingMeta = await this.resolveBookingMeta(
      String(testimonial.bookingId),
    );
    const subject = `Booking Testimonial ${actionLabel} - ${bookingMeta.productName} (${bookingMeta.bookingCode})`;
    const content = this.buildAdminEmailContent(
      testimonial,
      actionLabel,
      guestEmail,
      guestPhone,
      guestName,
      bookingMeta.bookingCode,
    );

    await axios.post(
      `${this.notificationServiceUrl}/api/notification/send`,
      {
        to: [this.testimonialAdminEmail],
        type: 'EMAIL',
        subject,
        content,
        keywords: {
          bookingCode: bookingMeta.bookingCode,
          productName: bookingMeta.productName,
          rating: testimonial.rating,
          reviewTitle: testimonial.reviewTitle,
          action: actionLabel,
        },
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.ADMIN,
      },
      {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  private async sendClientThankYou(
    testimonial: BookingTestimonial,
    action: 'CREATED' | 'UPDATED',
    guestEmail: string,
    guestName: string,
  ): Promise<void> {
    if (!this.notificationServiceUrl || !guestEmail) return;
    const bookingMeta = await this.resolveBookingMeta(
      String(testimonial.bookingId),
    );
    const isCreated = action === 'CREATED';
    const subject = isCreated
      ? 'Thank you for sharing your testimonial'
      : 'Your testimonial has been updated';
    const content = this.buildClientEmailContent(
      testimonial,
      isCreated,
      guestName,
      bookingMeta.productName,
    );

    await axios.post(
      `${this.notificationServiceUrl}/api/notification/send`,
      {
        to: [guestEmail],
        type: 'EMAIL',
        subject,
        content,
        keywords: {
          guestName,
          bookingId: testimonial.bookingId,
          rating: testimonial.rating,
          reviewTitle: testimonial.reviewTitle,
        },
        withGeneralTemplate: true,
        sendNotificationTo: NotificationSendTypeEnum.CLIENT,
      },
      {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  private buildAdminEmailContent(
    testimonial: BookingTestimonial,
    actionLabel: string,
    guestEmail: string,
    guestPhone: string,
    guestName: string,
    bookingCode: string,
  ): string {
    const submittedAt = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    const imagePreview = Array.isArray(testimonial.imageUrls)
      ? testimonial.imageUrls
          .map(
            (u) =>
              `<div style="display:inline-block; width:48%; margin:1%; vertical-align:top; text-align:center;">
                <img src="${u}" alt="testimonial image" style="width:100%; max-width:260px; height:auto; border:1px solid #eee; border-radius:6px;" />
              </div>`,
          )
          .join('')
      : '';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:Arial,sans-serif; color:#333;">
  <div style="background-color:#8B4513; color:#ffffff; padding:24px; text-align:center;">
    <h2 style="margin:0;">Booking Testimonial ${actionLabel}</h2>
  </div>
  <div style="padding:24px;">
    <p style="margin:0 0 12px 0;">A testimonial was ${actionLabel.toLowerCase()}.</p>
    <table style="width:100%; border-collapse:collapse;">
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa; width:220px;"><strong>Booking Code</strong></td><td style="padding:10px; border:1px solid #eee;">${bookingCode}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Guest Name</strong></td><td style="padding:10px; border:1px solid #eee;">${guestName}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Guest Email</strong></td><td style="padding:10px; border:1px solid #eee;">${guestEmail || '-'}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Guest Contact Number</strong></td><td style="padding:10px; border:1px solid #eee;">${guestPhone || '-'}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Rating</strong></td><td style="padding:10px; border:1px solid #eee;">${testimonial.rating}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Title</strong></td><td style="padding:10px; border:1px solid #eee;">${testimonial.reviewTitle || '-'}</td></tr>
      <tr><td style="padding:10px; border:1px solid #eee; background:#f8f9fa;"><strong>Review</strong></td><td style="padding:10px; border:1px solid #eee; white-space:pre-wrap;">${testimonial.reviewText || '-'}</td></tr>
    </table>
    ${
      imagePreview
        ? `<div style="margin-top:14px;"><strong>Images</strong><div style="margin-top:8px;">${imagePreview}</div></div>`
        : ''
    }
    <p style="margin-top:16px; font-size:12px; color:#666;">Generated at: ${submittedAt}</p>
  </div>
</div>`;
  }

  private buildClientEmailContent(
    testimonial: BookingTestimonial,
    isCreated: boolean,
    guestName: string,
    productName: string,
  ): string {
    const title = isCreated
      ? 'Thank you for your testimonial'
      : 'Your testimonial has been updated';
    const body = isCreated
      ? 'Thank you for sharing your feedback with us. We appreciate your time.'
      : 'Your testimonial update has been received successfully.';
    const imagePreview = Array.isArray(testimonial.imageUrls)
      ? testimonial.imageUrls
          .map(
            (u) =>
              `<div style="display:inline-block; width:48%; margin:1%; vertical-align:top; text-align:center;">
                <img src="${u}" alt="testimonial image" style="width:100%; max-width:260px; height:auto; border:1px solid #eee; border-radius:6px;" />
              </div>`,
          )
          .join('')
      : '';

    return `
<div style="max-width:700px; margin:20px auto; background-color:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,0.1); font-family:Arial,sans-serif; color:#333;">
  <div style="background-color:#8B4513; color:#ffffff; padding:24px; text-align:center;">
    <h2 style="margin:0;">${title}</h2>
  </div>
  <div style="padding:24px;">
    <p>Dear ${guestName},</p>
    <p>${body}</p>
    <div style="margin:16px 0; border:1px solid #eee; border-radius:8px; overflow:hidden;">
      <div style="background:#f8f9fa; padding:10px 12px; font-weight:600;">Your Review Summary</div>
      <table style="width:100%; border-collapse:collapse;">
        <tr>
          <td style="padding:10px 12px; border-top:1px solid #eee; width:180px; color:#555;"><strong>Product</strong></td>
          <td style="padding:10px 12px; border-top:1px solid #eee;">${productName || 'Booking'}</td>
        </tr>
        <tr>
          <td style="padding:10px 12px; border-top:1px solid #eee; color:#555;"><strong>Rating</strong></td>
          <td style="padding:10px 12px; border-top:1px solid #eee;">${testimonial.rating}/5</td>
        </tr>
        <tr>
          <td style="padding:10px 12px; border-top:1px solid #eee; color:#555;"><strong>Review Title</strong></td>
          <td style="padding:10px 12px; border-top:1px solid #eee;">${testimonial.reviewTitle || '-'}</td>
        </tr>
        <tr>
          <td style="padding:10px 12px; border-top:1px solid #eee; color:#555; vertical-align:top;"><strong>Review Text</strong></td>
          <td style="padding:10px 12px; border-top:1px solid #eee; white-space:pre-wrap;">${testimonial.reviewText || '-'}</td>
        </tr>
      </table>
    </div>
    ${
      imagePreview
        ? `<div style="margin:16px 0;">
            <div style="font-weight:600; margin-bottom:8px;">Images</div>
            <div>${imagePreview}</div>
          </div>`
        : ''
    }
    <p style="margin-top:20px;">Thanks again,<br/>AOAP Team</p>
  </div>
</div>`;
  }

  private async resolveGuestActorName(
    guestId?: string,
  ): Promise<string | null> {
    const safeGuestId = String(guestId || '').trim();
    if (!safeGuestId) return null;
    const guest = await this.guestsRepo.validateUserById(safeGuestId);
    if (!guest) return null;
    const firstName = String((guest as any)?.profile?.firstName || '').trim();
    const lastName = String((guest as any)?.profile?.lastName || '').trim();
    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
    if (fullName) return fullName;
    const displayName = String((guest as any)?.name || '').trim();
    if (displayName) return displayName;
    const email = String((guest as any)?.email || '').trim();
    return email || null;
  }

  private async resolveBookingMeta(bookingId: string): Promise<{
    bookingCode: string;
    productName: string;
  }> {
    try {
      const detail: any = await this.bookingsRepo.getBookingDetail(
        String(bookingId),
      );
      const bookingCode = String(detail?.bookingCode || bookingId);
      const firstProductName = String(
        detail?.units?.[0]?.product?.name || '',
      ).trim();
      return {
        bookingCode,
        productName: firstProductName || 'Booking',
      };
    } catch {
      return {
        bookingCode: String(bookingId),
        productName: 'Booking',
      };
    }
  }
}
