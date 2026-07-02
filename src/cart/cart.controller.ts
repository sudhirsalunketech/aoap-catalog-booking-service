import {
  AddCartChargesDto,
  AddCartItemDto,
  CartCountApiResponseDto,
  CartUnitAvailabilityApiResponseDto,
  CartPricingComparisonApiResponseDto,
  CartGuestInfoDto,
  CartLoginDto,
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
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { getCartSessionTokenFromRequest } from '../partial-payment/cart-session-token.util';
import { CartService } from './cart.service';
@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Post('add-item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add or Update item(s) in cart - Single or Multiple Products',
    description:
      'Unified endpoint for adding new products or updating existing ones in the cart. ' +
      'If a product with the same productId, unitId, startDate, and endDate already exists, ' +
      'it will be updated (quantities are merged/additive). Otherwise, a new item is added. ' +
      '\n\n' +
      'Cart Session Handling: ' +
      '- If cartId is provided: Uses existing cart session (no new session created). Use this when sharing cart or adding to existing cart. ' +
      '- If cartId is NOT provided: Creates new cart session or uses existing from cookie/JWT token. ' +
      '\n\n' +
      'Payload Formats: ' +
      '1) Single item: Provide productId and other fields directly in the root object. ' +
      '2) Multiple items: Provide an items array with one or more products. ' +
      '\n\n' +
      'Update Behavior: ' +
      '- cartItemId + cartId provided = UPDATE that specific cart item (quantity replaced, not merged) ' +
      '- Same productId + unitId + startDate + endDate = UPDATE (merge quantities, update other fields) ' +
      '- Different combination = ADD (new cart item) ' +
      '\n\n' +
      'Technical Details: ' +
      'Step 1: Gets existing cart (if cartId provided) OR creates cart session in cart.cart_sessions table. ' +
      'Step 2: Adds/updates item(s) in cart_items table. ' +
      'If guest_id in payload OR from JWT token, gets auth_session_id from auth_refresh_tokens. ' +
      'Sets session_token as cookie (server-side). Status: ACTIVE, expires_at: 15 days, ' +
      'last_activity_at: updated when item added/updated, created_at: current time. ' +
      'Note: startDate and endDate must be in YYYY-MM-DD format (date only, not datetime).',
  })
  @ApiResponse({
    status: 200,
    description:
      'Item(s) added or updated in cart successfully. Returns cart data with sessionToken and cartId.',
  })
  @ApiBody({
    description:
      'Request body supports two formats: single item (productId at root) or multiple items (items array). ' +
      'If an item with the same productId + unitId + startDate + endDate exists, it will be updated (quantities merged). ' +
      'Otherwise, a new cart item will be created.',
    examples: {
      'Example 1: Single Item - Add New Product (New Cart)': {
        summary: 'Adding a new product to cart (creates new cart session)',
        description:
          'Use this format when adding a product for the first time. Creates a new cart session and cart item. ' +
          'No cartId provided = new cart session created. attribute is required (adult, child, pet; pet max 5).',
        value: {
          productId: '3',
          unitId: '1',
          quantity: 1,
          durationUnit: 'day',
          startDate: '2025-12-24',
          endDate: '2025-12-27',
          guestsCount: 2,
          attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
        },
      },
      'Example 1b: Single Item - Add to Existing Cart (cartId provided)': {
        summary: 'Adding a product to existing cart (using cartId)',
        description:
          'Use this when you have a cartId (e.g., from shared cart). ' +
          'cartId provided = uses existing cart session, no new session created.',
        value: {
          cartId: '123', // Existing cart ID - uses this cart, doesn't create new
          productId: '3',
          unitId: '1',
          quantity: 1,
          durationUnit: 'day',
          startDate: '2025-12-24',
          endDate: '2025-12-27',
          guestsCount: 2,
          attribute: { adult: 1, child: 1, pet: 0, isLocked: false },
        },
      },
      'Example 2: Single Item - Update Existing Product': {
        summary: 'Updating an existing product in cart',
        description:
          'If the same productId + unitId + startDate + endDate already exists in cart, ' +
          'this will UPDATE it: quantity will be added (1 + existing), rate snapshot refreshed, ' +
          'and other fields updated. If different dates/unit, it will ADD as new item.',
        value: {
          productId: '3',
          unitId: '1',
          quantity: 1, // This will be ADDED to existing quantity (e.g., if cart has 2, becomes 3)
          durationUnit: 'day',
          startDate: '2025-12-24', // Same dates as existing item
          endDate: '2025-12-27', // Same dates as existing item
          guestsCount: 2,
          attribute: { adult: 2, child: 0, pet: 1, isLocked: false },
        },
      },
      'Example 2b: Single Item - Update by cartItemId': {
        summary: 'Updating a specific cart item by cartItemId',
        description:
          'When cartItemId and cartId are provided, updates that exact cart line item. ' +
          'Quantity is replaced (not merged). Same validation as PUT /api/cart/item.',
        value: {
          cartId: '6',
          cartItemId: '12',
          productId: '3',
          unitId: '1',
          quantity: 2,
          durationUnit: 'day',
          startDate: '2025-12-24',
          endDate: '2025-12-27',
          guestsCount: 2,
          attribute: { adult: 2, child: 0, pet: 0, isLocked: false },
        },
      },
      'Example 3: Single Item - Add Same Product Different Dates': {
        summary: 'Adding same product with different dates (creates new item)',
        description:
          'Same productId and unitId but different startDate/endDate will create a NEW cart item ' +
          'because the date combination is different.',
        value: {
          productId: '3',
          unitId: '1',
          quantity: 1,
          durationUnit: 'day',
          startDate: '2025-12-24', // Different dates = new item
          endDate: '2025-12-27', // Different dates = new item
          guestsCount: 2,
          attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
        },
      },
      'Example 4: Multiple Items - Add Multiple New Products': {
        summary: 'Adding multiple different products at once',
        description:
          'Add multiple products in one API call. Each product is checked individually - ' +
          'if it exists (same productId + unitId + dates), it updates; otherwise, it adds new. ' +
          'attribute is required per item (adult, child, pet; pet max 5).',
        value: {
          items: [
            {
              productId: '3',
              unitId: '1',
              quantity: 1,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
              guestsCount: 2, // Must be <= product.attributes.people (e.g., 4)
            },
            {
              productId: '2',
              unitId: '5',
              quantity: 2,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              guestsCount: 1,
              attribute: { adult: 1, child: 0, pet: 0, isLocked: true },
            },
          ],
        },
      },
      'Example 4b: Multiple Units - Same Product Different Units': {
        summary: 'Adding multiple units of the same product',
        description:
          'Example showing how to add multiple units from the same product. ' +
          'Each unit is validated separately. attribute is required per item (adult, child, pet; pet max 5).',
        value: {
          items: [
            {
              productId: '3',
              unitId: '1',
              quantity: 1,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              guestsCount: 4,
              attribute: { adult: 2, child: 2, pet: 0, isLocked: true },
            },
            {
              productId: '3',
              unitId: '2',
              quantity: 1,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              guestsCount: 3,
              attribute: { adult: 2, child: 1, pet: 0, isLocked: true },
            },
            {
              productId: '3',
              unitId: '3',
              quantity: 1,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              guestsCount: 2,
              attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
            },
          ],
        },
      },
      'Example 5: Multiple Items - Mix Add and Update': {
        summary: 'Adding new product AND updating existing one in same call',
        description:
          'First item already exists in cart (will UPDATE - merge quantities). ' +
          'Second item is new (will ADD as new cart item).',
        value: {
          items: [
            {
              productId: '3',
              unitId: '1',
              quantity: 1, // Will be ADDED to existing quantity (if item exists)
              durationUnit: 'day',
              startDate: '2025-12-24', // Same as existing item = UPDATE
              endDate: '2025-12-27', // Same as existing item = UPDATE
              guestsCount: 2,
              attribute: { adult: 1, child: 1, pet: 0, isLocked: true },
            },
            {
              productId: '4', // New product - will be ADDED as new item
              unitId: '2',
              quantity: 1,
              durationUnit: 'day',
              startDate: '2025-12-24',
              endDate: '2025-12-27',
              guestsCount: 1,
              attribute: { adult: 1, child: 0, pet: 0, isLocked: true },
            },
          ],
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description:
      'Success response. Shows cart with all items. Items may be newly added or updated (if they already existed).',
    schema: {
      examples: {
        'Single Item Added': {
          summary: 'Response when adding a new product',
          value: {
            cart: {
              cartId: '1',
              sessionToken: 'uuid-here',
              guestId: null,
              authSessionId: null,
              status: 'ACTIVE',
              expiresAt: '2025-01-14T10:30:00Z',
              lastActivityAt: '2024-12-30T10:30:00Z',
              items: [
                {
                  cartItemId: '1',
                  productId: '3',
                  productName: 'Blue Duplex D Cabins',
                  unitId: '1',
                  quantity: 1, // New item added
                  startDate: '2025-12-24',
                  endDate: '2025-12-27',
                  guestsCount: 2,
                },
              ],
            },
            sessionToken: 'uuid-here',
            cartId: '1',
            message: 'Item added to cart successfully',
          },
        },
        'Single Item Updated': {
          summary: 'Response when updating an existing product',
          value: {
            cart: {
              cartId: '1',
              sessionToken: 'uuid-here',
              guestId: null,
              authSessionId: null,
              status: 'ACTIVE',
              expiresAt: '2025-01-14T10:30:00Z',
              lastActivityAt: '2024-12-30T10:30:00Z',
              items: [
                {
                  cartItemId: '1',
                  productId: '3',
                  productName: 'Blue Duplex D Cabins',
                  unitId: '1',
                  quantity: 2, // Updated: was 1, added 1 more = 2
                  startDate: '2025-12-24',
                  endDate: '2025-12-27',
                  guestsCount: 2,
                },
              ],
            },
            sessionToken: 'uuid-here',
            cartId: '1',
            message: 'Item added to cart successfully',
          },
        },
        'Multiple Items - Mix': {
          summary:
            'Response when adding multiple items (some new, some updated)',
          value: {
            cart: {
              cartId: '1',
              sessionToken: 'uuid-here',
              guestId: null,
              authSessionId: null,
              status: 'ACTIVE',
              expiresAt: '2025-01-14T10:30:00Z',
              lastActivityAt: '2024-12-30T10:30:00Z',
              items: [
                {
                  cartItemId: '1',
                  productId: '3',
                  productName: 'Blue Duplex D Cabins',
                  unitId: '1',
                  quantity: 2, // Updated: was 1, added 1 more
                  startDate: '2025-12-24',
                  endDate: '2025-12-27',
                  guestsCount: 2,
                },
                {
                  cartItemId: '2',
                  productId: '4',
                  productName: 'Cabin A7',
                  quantity: 1, // New item added
                  startDate: '2025-12-24',
                  endDate: '2025-12-27',
                  guestsCount: 1,
                },
              ],
            },
            sessionToken: 'uuid-here',
            cartId: '1',
            message: 'Items added to cart successfully',
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid input data',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found (when cartId provided but not found)',
  })
  async addItemToCart(
    @Body() dto: AddCartItemDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Get session token from cookie if exists
    const sessionTokenFromCookie = req.cookies?.cartSessionToken;

    // Get guest_id from JWT token if user is logged in (optional - JWT guard not required)
    // If JWT is present, extract guest_id from req.user
    const guestIdFromJwt =
      (req as any).user?.userId || (req as any).user?.sub || undefined;

    // Call service with session token from cookie and guest_id from JWT
    const result = await this.cartService.addItemToCart(
      dto,
      sessionTokenFromCookie,
      guestIdFromJwt,
    );

    // Set session token as cookie (15 days expiry, same as cart expiration)
    res.cookie('cartSessionToken', result.sessionToken, {
      httpOnly: true, // Prevents XSS attacks
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // Prevents CSRF attacks
      maxAge: 15 * 24 * 60 * 60 * 1000, // 15 days (matches cart expiration)
      path: '/', // Available for all routes
    });

    // Return cart data with sessionToken and cartId (client can also set cookie if needed)
    const itemCount = dto.items && dto.items.length > 0 ? dto.items.length : 1;
    const message =
      itemCount > 1
        ? 'Items processed in cart successfully'
        : 'Item processed in cart successfully';

    return {
      ...result,
      message,
    };
  }

  @Post('guest-info')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add or update guest information in cart',
    description:
      'Stores minimal data in cart_guest_info table (cartId, firstName, lastName, email, phone, type). ' +
      'Full profile data (dob, address fields, postalCode) is stored ONLY in auth.guest_profiles table. ' +
      'Creates or updates guest in auth.guests table and profile in auth.guest_profiles table.',
  })
  @ApiBody({
    description: 'Guest information payload',
    type: CartGuestInfoDto,
    examples: {
      withGuestId: {
        summary: 'Payload with guestId (update existing auth guest)',
        description:
          'Use this when guestId is already known. Updates auth guest identity and profile.',
        value: {
          cartId: '6',
          guestId: '123',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          phone: '+1234567890',
          type: 'ADULT',
          dob: '1990-05-15',
          addressLine1: '123 Main Street',
          addressLine2: 'Apt 4B',
          city: 'New York',
          state: 'NY',
          country: 'USA',
          postalCode: '10001',
        },
      },
      withoutGuestId: {
        summary: 'Payload without guestId (create/find guest automatically)',
        description:
          'Use this when guestId is not available. System will find/create guest by email/mobile.',
        value: {
          cartId: '6',
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          phone: '+1987654321',
          type: 'ADULT',
          dob: '1992-07-21',
          addressLine1: '45 Park Avenue',
          city: 'Austin',
          state: 'TX',
          country: 'USA',
          postalCode: '73301',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Guest info added/updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  async addGuestInfo(@Body() dto: CartGuestInfoDto) {
    return await this.cartService.addGuestInfo(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login in cart context',
    description:
      'Checks if guest exists by email. If exists, returns guest_id. If not, creates new guest and returns guest_id. Updates cart_sessions with guest_id and adds guest data to cart_guest_info.',
  })
  @ApiResponse({
    status: 200,
    description: 'Login successful, returns guest_id and updated cart',
    schema: {
      example: {
        guestId: '123e4567-e89b-12d3-a456-426614174000',
        cart: {
          cartId: 1,
          guestId: 123,
          status: 'ACTIVE',
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  async loginInCart(@Body() dto: CartLoginDto) {
    return await this.cartService.loginInCart(dto);
  }

  @Post('payment/charges')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add payment charges to cart items',
    description:
      'Adds multiple charges (tax, service fee, etc.) to cart items. Each charge is linked to a specific cart_item_id.',
  })
  @ApiResponse({
    status: 200,
    description: 'Charges added successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart or cart item not found',
  })
  async addCharges(@Body() dto: AddCartChargesDto) {
    return await this.cartService.addCharges(dto);
  }

  @Post('checkout-session')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Create checkout session',
    description:
      'Creates a checkout session record after charges are added. Stores payment_intent_id, status, step, and expiry information.',
  })
  @ApiResponse({
    status: 200,
    description: 'Checkout session created successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  @ApiResponse({
    status: 409,
    description:
      'Conflict - Unit already booked for selected date range (pending/payment/confirmed booking exists)',
    schema: {
      example: {
        statusCode: 409,
        message: 'Unit already booked for selected date range',
        error: 'Conflict',
      },
    },
  })
  async createCheckoutSession(@Body() dto: CreateCheckoutSessionDto) {
    return await this.cartService.createCheckoutSession(dto);
  }

  @Post('share-invite')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create share invite for cart',
    description:
      'Generates 6-character alphanumeric cart_share_code(s) and stores metadata. Accepts single email or array of emails. Requires cart to be ACTIVE. Returns share URL(s).',
  })
  @ApiResponse({
    status: 201,
    description: 'Share invite(s) created',
  })
  async shareCart(@Body() dto: CartShareDto): Promise<CartShareResponseDto> {
    return this.cartService.shareCart(dto);
  }

  @Get('share-invite')
  @ApiOperation({
    summary: 'List cart share invites (cart_sharing)',
    description:
      'Requires cartId and guestId (must match cart owner). activeOnly: true = only is_active rows; false = only inactive rows; omit = all rows.',
  })
  @ApiQuery({ name: 'cartId', required: true, example: '9' })
  @ApiQuery({ name: 'guestId', required: true, example: '30' })
  @ApiQuery({
    name: 'activeOnly',
    required: false,
    enum: ['true', 'false'],
    description:
      'true = only active (is_active=true). false = only inactive (is_active=false). Omit this param to return both.',
    example: 'false',
  })
  @ApiResponse({
    status: 200,
    description:
      'List of cart_sharing records with permission and optional invitee name',
    type: CartSharingGuestListItemDto,
    isArray: true,
  })
  @ApiResponse({
    status: 400,
    description: 'Missing cartId/guestId or cart not owned by guest',
  })
  @ApiResponse({ status: 404, description: 'Cart not found' })
  async listCartShareInvites(
    @Query('cartId') cartId: string,
    @Query('guestId') guestId: string,
    @Query('activeOnly') activeOnly?: string,
  ): Promise<CartSharingGuestListItemDto[]> {
    const v =
      activeOnly === undefined || activeOnly === null
        ? ''
        : String(activeOnly).trim().toLowerCase();
    let shareFilter: 'all' | 'active' | 'inactive' = 'all';
    if (v === 'true' || v === '1' || v === 'yes') {
      shareFilter = 'active';
    } else if (v === 'false' || v === '0' || v === 'no') {
      shareFilter = 'inactive';
    }
    return await this.cartService.listCartShareInvites(cartId, guestId, {
      shareFilter,
    });
  }

  @Get('share-invite/:cartShareCode/:cartId')
  @ApiOperation({
    summary: 'Verify cart share with cartShareCode, cartId, and email',
    description:
      'Checks if cartShareCode exists for the cartId and verifies email matches. Returns true if all three match.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification successful - all values match',
    schema: {
      example: {
        isValid: true,
        message: 'Cart share verified successfully',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart share not found or values do not match',
  })
  async verifyCartShareByCode(
    @Param('cartShareCode') cartShareCode: string,
    @Param('cartId') cartId: string,
    @Query('email') email: string,
  ) {
    return await this.cartService.verifyCartShareByCode(
      cartShareCode,
      cartId,
      email,
    );
  }

  @Get('share-invite/:encryptedCartId')
  @ApiOperation({
    summary: 'Validate cart from encrypted cart ID in URL',
    description:
      'Decrypts cart ID from URL and checks if cart is available. Returns success if cart exists and is active. Frontend should then show popup for email and code. URL format: /api/cart/share-invite/{encryptedCartId}',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart is available and active',
    schema: {
      example: {
        cartId: '2',
        isValid: true,
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart no longer available',
  })
  async validateCartFromUrl(@Param('encryptedCartId') encryptedCartId: string) {
    return await this.cartService.validateCartFromUrl(encryptedCartId);
  }

  @Post('share-invite/:cartShareCode/:encryptedCartId/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify and access shared cart (legacy format)',
    description:
      'Handles legacy URL format. Verifies email and cartShareCode match with the cartId (from encrypted URL).',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification successful, cart data returned',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart email not present or cart code wrong',
  })
  async verifyCartShareLegacy(
    @Param('cartShareCode') cartShareCode: string,
    @Param('encryptedCartId') encryptedCartId: string,
    @Body() dto: VerifyCartShareDto,
  ) {
    // Use the encryptedCartId from URL, cartShareCode should match the one in dto
    return await this.cartService.verifyCartShare(encryptedCartId, dto);
  }

  @Post('share-invite/:encryptedCartId/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify and access shared cart',
    description:
      'Verifies email and cartShareCode match with the cartId (from encrypted URL). Returns cart data if verification succeeds.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification successful, cart data returned',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart email not present or cart code wrong',
  })
  async verifyCartShare(
    @Param('encryptedCartId') encryptedCartId: string,
    @Body() dto: VerifyCartShareDto,
  ) {
    return await this.cartService.verifyCartShare(encryptedCartId, dto);
  }

  @Put('share-invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update cart sharing permission',
    description:
      'Update permission (VIEWER/EDITOR) for a cart share. Requires cartShareId and permissions.',
  })
  @ApiResponse({
    status: 200,
    description: 'Share permission updated',
  })
  @ApiResponse({
    status: 404,
    description: 'Share link not found',
  })
  async updateCartShare(@Body() dto: UpdateCartShareDto) {
    return await this.cartService.updateCartShare(dto);
  }

  @Delete('share-invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete cart share (soft delete)',
    description:
      'Soft deletes a cart share by setting isActive to false. Requires cartShareId.',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart share deleted successfully',
    schema: {
      example: {
        message: 'Cart share deleted successfully',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart share not found',
  })
  async deleteCartShare(@Body() dto: DeleteCartShareDto) {
    return await this.cartService.deleteCartShare(dto);
  }

  @Post('share-invite/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Restore cart share',
    description:
      'Restores a deleted cart share by setting isActive to true. Requires cartShareId.',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart share restored successfully',
    schema: {
      example: {
        message: 'Cart share restored successfully',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart share not found',
  })
  async restoreCartShare(@Body() dto: RestoreCartShareDto) {
    return await this.cartService.restoreCartShare(dto);
  }

  @Put('item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update cart item',
    description:
      'Updates an existing cart item. If dates or guestsCount are changed, rateSnapshot will be recalculated automatically. ' +
      'Returns the same cart + pricing payload as POST /api/cart/add-item (including taxAmount).',
  })
  @ApiResponse({
    status: 200,
    description:
      'Cart item updated successfully. Returns cart data with sessionToken, cartId, and pricing (including taxAmount).',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart item or cart not found',
  })
  @ApiResponse({
    status: 400,
    description:
      'Bad request — missing cartId/cartItemId, cart or item inactive, or cartId mismatch',
  })
  @ApiResponse({
    status: 409,
    description:
      'Conflict — another cart item with the same product, unit, and dates already exists in this cart',
  })
  async updateCartItem(@Body() dto: UpdateCartItemDto) {
    const result = await this.cartService.updateCartItem(dto);
    return {
      ...result,
      message: 'Cart item updated successfully',
    };
  }

  @Delete('item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete cart item',
    description:
      'Permanently removes a cart item and its line charges from the cart. Updates cart last_activity_at and recalculates pricing.',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart item deleted successfully',
    schema: {
      example: {
        message: 'Cart item deleted successfully',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart item or cart not found',
  })
  @ApiResponse({
    status: 400,
    description:
      'Bad request — missing cartId/cartItemId, cart or item inactive, or cartId mismatch',
  })
  async deleteCartItem(@Body() dto: DeleteCartItemDto) {
    const result = await this.cartService.deleteCartItem(dto);
    return {
      ...result,
      message: 'Cart item deleted successfully',
    };
  }

  @Get(':cartId/count')
  @ApiOperation({
    summary: 'Get cart item count',
    description:
      'Returns only the number of active line items for a cart. Use this for cart badge/summary without loading full cart data.\n\n' +
      'Cart session: `sessionToken` query param, or `cartSessionToken` cookie/header from POST /api/cart/add-item.',
  })
  @ApiQuery({
    name: 'sessionToken',
    required: false,
    description:
      'Cart session token from POST /api/cart/add-item (alternative to cartSessionToken cookie/header)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Cart item count wrapped in `{ status, message, data }`. `data.cartCount` is the number of active line items.',
    type: CartCountApiResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  @ApiResponse({
    status: 400,
    description:
      'Missing or invalid cart session token, or cart is inactive or no longer available',
  })
  async getCartItemCount(
    @Param('cartId') cartId: string,
    @Req() req: Request,
  ): Promise<CartCountApiResponseDto> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    return await this.cartService.getCartItemCount(cartId, sessionToken);
  }

  @Get(':cartId/unit-availability')
  @ApiOperation({
    summary: 'Check cart item unit availability',
    description:
      'Returns per cart item flags indicating whether the selected unit is still available for the stay dates. ' +
      'Checks booking_units overlap (same logic as add-to-cart validation). Lightweight — does not return full cart data.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Unit availability wrapped in `{ status, message, data }`. `data` contains per-item availability flags.',
    type: CartUnitAvailabilityApiResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  @ApiResponse({
    status: 400,
    description: 'Cart is inactive or no longer available',
  })
  async getCartUnitAvailability(
    @Param('cartId') cartId: string,
  ): Promise<CartUnitAvailabilityApiResponseDto> {
    return await this.cartService.getCartUnitAvailability(cartId);
  }

  @Get(':cartId/pricing-comparison')
  @ApiOperation({
    summary: 'Compare cart prices with current price matrix',
    description:
      'Read-only endpoint. Returns each cart line item with stored cart price (old) vs live price-matrix price (new). ' +
      'Includes unit, quantity, dates, guests, nightly rate breakdown, and per-item/cart totals. ' +
      'Does **not** update cart_items.rate_snapshot or cart_pricing — safe to call before checkout to detect admin price changes.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Pricing comparison wrapped in `{ status, message, data }`. `data.hasAnyPriceChange` is true when any item price differs from the cart snapshot.',
    type: CartPricingComparisonApiResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  @ApiResponse({
    status: 400,
    description: 'Cart is inactive or no longer available',
  })
  async getCartPricingComparison(
    @Param('cartId') cartId: string,
  ): Promise<CartPricingComparisonApiResponseDto> {
    return await this.cartService.getCartPricingComparison(cartId);
  }

  @Get(':cartId')
  @ApiOperation({
    summary: 'Get cart by ID',
    description:
      'Retrieves cart with all related items, guest info, pricing, and sharing information. Items include enriched product details (name, price, stay nights, etc.).',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart retrieved successfully with enriched product details',
    schema: {
      example: {
        cartId: '1',
        sessionToken: 'uuid-here',
        items: [
          {
            cartItemId: '1',
            productId: '1',
            productName: 'Trackside Bunk House',
            productCode: 'TRACK001',
            productImage: 'https://example.com/image.jpg',
            catalogProduct: {
              productId: 1,
              attributes: {
                people: 16,
                no_of_bedrooms: 4,
                no_of_beds: 8,
                no_of_bathrooms: 2,
              },
            },
            startDate: '2024-01-01',
            endDate: '2024-01-07',
            guestsCount: 16,
            stayNights: 6,
            totalMinPrice: 6669.0,
            currencyCode: 'USD',
            quantity: 1,
          },
        ],
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  async getCartById(@Param('cartId') cartId: string) {
    return await this.cartService.getCartById(cartId);
  }
}
