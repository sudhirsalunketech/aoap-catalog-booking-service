import {
  AddCartChargesDto,
  AddCartItemDto,
  CartGuestInfoDto,
  CartLoginDto,
  CartRepo,
  CartShareDto,
  CartShareResponseDto,
  CreateCheckoutSessionDto,
  DeleteCartItemDto,
  DeleteCartShareDto,
  RestoreCartShareDto,
  UpdateCartItemDto,
  UpdateCartShareDto,
  VerifyCartShareDto,
  WinstonLogger,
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
            this.config.get<string>('NOTIFICATION_SERVICE_URL') ||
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
                      <p>Best regards,<br>The Team</p>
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
                      <p>Best regards,<br>The Team</p>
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
    // Check if email and phone already exist for this cartId
    if (dto.cartId && dto.email && dto.phone) {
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
            throw new ConflictException({
              statusCode: 409,
              message: 'Email and mobile already exist',
              error: 'Conflict',
            });
          } else if (existingEmail) {
            throw new ConflictException({
              statusCode: 409,
              message: 'Email already exists',
              error: 'Conflict',
            });
          } else if (existingPhone) {
            throw new ConflictException({
              statusCode: 409,
              message: 'Mobile already exists',
              error: 'Conflict',
            });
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
      const notificationServiceUrl =
        this.config.get<string>('NOTIFICATION_SERVICE_URL') ||
        'http://localhost:9595';

      const notificationPayload = {
        to: [dto.email],
        type: 'EMAIL',
        subject: 'Guest Information Added to Cart',
        content: `
          <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
              <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Guest Information Confirmed</h2>
                <p>Hello {{firstName}},</p>
                <p>Your guest information has been successfully added to your cart.</p>
                <p><strong>Email:</strong> {{email}}</p>
                <p><strong>Phone:</strong> {{phone}}</p>
                <p>You can proceed with your booking. If you need to make any changes, please update your information in the cart.</p>
                <br>
                <p>Best regards,<br>The Team</p>
              </div>
            </body>
          </html>
        `,
        keywords: {
          firstName: dto.firstName,
          email: dto.email,
          phone: dto.phone || '',
        },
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

  async getCartById(cartId: string) {
    return await this.cartRepo.getCartById(cartId);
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
      this.config.get<string>('NOTIFICATION_SERVICE_URL') ||
      'http://localhost:9595';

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
                <p>Best regards,<br>The Team</p>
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
        this.config.get<string>('NOTIFICATION_SERVICE_URL') ||
        'http://localhost:9595';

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
                <p>Best regards,<br>The Team</p>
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
        this.config.get<string>('NOTIFICATION_SERVICE_URL') ||
        'http://localhost:9595';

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
                <p>Best regards,<br>The Team</p>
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
