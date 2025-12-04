import {
  AddCartChargesDto,
  AddCartItemDto,
  CartGuestInfoDto,
  CartLoginDto,
  CartShareDto,
  CreateCheckoutSessionDto,
  DeleteCartItemDto,
  UpdateCartItemDto,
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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CartService } from './cart.service';
@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Post('add-item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add item to cart',
    description:
      'Step 1: Creates cart session in cart.cart_sessions table. Step 2: Adds item to cart_items table. ' +
      'If guest_id in payload OR from JWT token, gets auth_session_id from auth_refresh_tokens. ' +
      'Sets session_token as cookie (server-side). Status: ACTIVE, expires_at: 15 days, ' +
      'last_activity_at: updated when item added, created_at: current time.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Item added to cart successfully. Returns cart data with sessionToken and cartId.',
    schema: {
      example: {
        cart: {
          cartId: '1',
          sessionToken: 'uuid-here',
          guestId: '123', // Can be guest ID string or null if not logged in
          authSessionId: '456', // token_id from auth_refresh_tokens or null
          status: 'ACTIVE',
          expiresAt: '2025-01-14T10:30:00Z', // 15 days from now
          lastActivityAt: '2024-12-30T10:30:00Z',
        },
        sessionToken: 'uuid-here',
        cartId: '1',
        message: 'Item added to cart successfully',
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
    return {
      ...result,
      message: 'Item added to cart successfully',
    };
  }

  @Post('guest-info')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add or update guest information in cart',
    description:
      'Inserts or updates guest information in cart_guest_info table for the specified cart.',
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

  @Post('share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Share cart with another user',
    description:
      'Generates a share code for the cart. Only allowed if cart does not have a registered guest (guest_id is null). Validates that cart has items before sharing.',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart shared successfully, returns share code',
    schema: {
      example: {
        cartShareId: 1,
        cartShareCode: 'ABC12345',
        cartId: 1,
        email: 'friend@example.com',
        permissions: ['read'],
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Cannot share cart - either has registered guest or is empty',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart not found',
  })
  async shareCart(@Body() dto: CartShareDto) {
    return await this.cartService.shareCart(dto);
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
  async createCheckoutSession(@Body() dto: CreateCheckoutSessionDto) {
    return await this.cartService.createCheckoutSession(dto);
  }

  @Put('item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update cart item',
    description:
      'Updates an existing cart item. If dates or guestsCount are changed, rateSnapshot will be recalculated automatically.',
  })
  @ApiResponse({
    status: 200,
    description: 'Cart item updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Cart item not found',
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid input data or validation failed',
  })
  async updateCartItem(@Body() dto: UpdateCartItemDto) {
    return await this.cartService.updateCartItem(dto);
  }

  @Delete('item')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete cart item',
    description:
      'Soft deletes a cart item by setting isActive to false. Updates cart last_activity_at.',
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
    description: 'Cart item not found',
  })
  async deleteCartItem(@Body() dto: DeleteCartItemDto) {
    return await this.cartService.deleteCartItem(dto);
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
