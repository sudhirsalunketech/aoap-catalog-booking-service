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
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';
import { AddonsService } from './addons.service';
import {
  CreateAddonDto,
  UpdateAddonDto,
  GetAddonsDto,
  AddonResponseDto,
  GetAddonsResponseDto,
  AddAddonToCartDto,
  AddAddonToCartResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  GetAddonDetailsDto,
  GetAddonDetailsResponseDto,
  RemoveAddonFromCartResponseDto,
  UpdateAddonCartDto,
  RemoveAddonFromCartDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Addons')
@Controller('master/addons')
export class AddonsController {
  constructor(private readonly addonsService: AddonsService) {}

  // ==================== ADMIN CRUD ====================

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a new add‑on',
    description:
      'Creates a new standalone add‑on with product code, name, max people, images, etc.',
  })
  @ApiBody({
    type: CreateAddonDto,
    description: 'Add‑on creation payload',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          productCode: 'ADDON_001',
          name: 'Premium Helmet',
          maxPeople: 4,
          description: 'High quality protective helmet',
          images: [
            'https://example.com/helmet1.jpg',
            'https://example.com/helmet2.jpg',
          ],
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Add‑on created successfully',
    type: AddonResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request body',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Product code already exists',
  })
  async create(
    @Body(new ValidationPipe({ transform: true })) dto: CreateAddonDto,
  ): Promise<AddonResponseDto> {
    return this.addonsService.create(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all add‑ons',
    description:
      'Retrieves a paginated list of all standalone add‑ons (admin view)',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'helmet',
    description: 'Search by name or product code',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number (default 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page (default: all)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add‑ons listing successfully',
    type: GetAddonsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid query parameters',
  })
  async findAll(
    @Query(new ValidationPipe({ transform: true })) dto: GetAddonsDto,
  ): Promise<GetAddonsResponseDto> {
    return this.addonsService.findAll(dto);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get add‑on by ID',
    description:
      'Retrieves detailed information about a specific add‑on (admin view)',
  })
  @ApiParam({
    name: 'id',
    description: 'Add‑on ID (primary key)',
    example: '1',
    type: 'number',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add‑on details successfully',
    type: AddonResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  async findOne(@Param('id') id: string): Promise<AddonResponseDto> {
    return this.addonsService.findOne(parseInt(id));
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update add‑on',
    description:
      'Updates an existing add‑on (name, description, maxPeople, images)',
  })
  @ApiParam({
    name: 'id',
    description: 'Add‑on ID to update',
    example: '1',
    type: 'number',
  })
  @ApiBody({
    type: UpdateAddonDto,
    description: 'Add‑on update payload',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          name: 'Deluxe Helmet',
          maxPeople: 6,
          description: 'Deluxe high quality helmet',
          images: ['https://example.com/deluxe-helmet.jpg'],
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add‑on updated successfully',
    type: AddonResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid update data',
  })
  async update(
    @Param('id') id: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdateAddonDto,
  ): Promise<AddonResponseDto> {
    return this.addonsService.update(parseInt(id), dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete add‑on (soft delete)',
    description: 'Soft deletes an add‑on by setting isActive = false',
  })
  @ApiParam({
    name: 'id',
    description: 'Add‑on ID to delete',
    example: '1',
    type: 'number',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add‑on deleted successfully',
    schema: {
      example: {
        deleted: true,
        message: 'Addon "Premium Helmet" has been successfully deactivated',
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  async delete(
    @Param('id') id: string,
  ): Promise<{ deleted: boolean; message: string }> {
    return this.addonsService.delete(parseInt(id));
  }

  @Put('restore/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Restore a soft‑deleted add‑on',
    description:
      'Restores a previously soft‑deleted add‑on by setting isActive = true',
  })
  @ApiParam({
    name: 'id',
    description: 'Add‑on ID to restore',
    example: '1',
    type: 'number',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add‑on restored successfully',
    schema: {
      example: {
        message: 'Addon "Deluxe Helmet" is now active',
        data: {
          productId: 48,
          productCode: 'ADDON_001',
          name: 'Deluxe Helmet',
          isActive: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found or already active',
  })
  async restore(
    @Param('id') id: string,
  ): Promise<{ message: string; data: AddonResponseDto }> {
    return this.addonsService.restore(parseInt(id));
  }


  @Get('activities-addons/list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activities listing of add‑ons',
    description:
      'Retrieves a paginated list of add‑ons with real‑time pricing, availability date, and filters (property, search, sub‑category).',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'breakfast',
    description: 'Search by product name, title, description, or overview',
  })
  @ApiQuery({
    name: 'activityDate',
    required: false,
    type: String,
    example: '2026-06-15',
    description: 'Pricing/availability date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'propertyId',
    required: false,
    type: String,
    example: '1',
    description: 'Filter by property ID',
  })
  @ApiQuery({
    name: 'subCategoryCodes',
    required: false,
    type: [String],
    example: ['ADD_ON', 'EXTERNAL_ACTIVITIES'],
    description: 'Filter by sub‑category codes (comma‑separated or array)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number (default 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page (default 10, max 100)',
  })
  @ApiQuery({
    name: 'isAdminView',
    required: false,
    type: Boolean,
    example: false,
    description: 'If true, includes inactive/unpublished products (admin only)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns customer add‑ons listing with pricing',
    type: GetActivitiesAddonsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid query parameters',
  })
  async getActivitiesAddons(
    @Query(new ValidationPipe({ transform: true })) dto: GetActivitiesAddonsDto,
  ): Promise<GetActivitiesAddonsResponseDto> {
    return this.addonsService.getActivitiesAddons(dto);
  }

  @Get('activities-addons/:addonId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activities details of a specific add‑on',
    description:
      'Retrieves full details of an add‑on including pricing, policy snapshot, attributes, and images.',
  })
  @ApiParam({
    name: 'addonId',
    description: 'Product ID of the add‑on',
    example: '10',
    type: 'string',
  })
  @ApiQuery({
    name: 'activityDate',
    required: false,
    type: String,
    example: '2026-06-15',
    description: 'Pricing/availability date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'isAdminView',
    required: false,
    type: Boolean,
    example: false,
    description:
      'If true, returns details even for inactive/unpublished products',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add‑on details successfully',
    type: GetAddonDetailsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  async getActivitiesAddonDetails(
    @Param('addonId') addonId: string,
    @Query(new ValidationPipe({ transform: true })) dto: GetAddonDetailsDto,
  ): Promise<GetAddonDetailsResponseDto> {
    return this.addonsService.getActivitiesAddonDetails(addonId, dto);
  }

  // ==================== CART OPERATIONS ====================

  @Post('add-to-cart')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add add‑on to cart',
    description:
      'Adds an add‑on to an existing cart session. If the same product for the same date already exists in the cart, quantities are merged.',
  })
  @ApiBody({
    type: AddAddonToCartDto,
    description: 'Add‑on selection payload with cart ID and product details',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          cartId: '12345',
          productId: '10',
          quantity: 2,
          date: '2026-06-15',
          guestsCount: 2,
          specialRequests: 'Vegetarian option preferred',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Add‑on added to cart successfully',
    type: AddAddonToCartResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request body or cart is inactive',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Cart or add‑on product not found',
  })
  async addToCart(
    @Body(new ValidationPipe({ transform: true })) dto: AddAddonToCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    return this.addonsService.addAddonToCart(dto);
  }

  @Put('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update add‑on in cart' })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item ID to update',
    example: '11',
  })
  @ApiQuery({
    name: 'cartId',
    required: false,
    description: 'Cart ID (required if bookingId not provided)',
  })
  @ApiQuery({
    name: 'cartId',
    required: false,
    description: 'Cart ID (alternative to Booking Id)',
  })
  @ApiBody({ type: UpdateAddonCartDto, description: 'Update quantity or date' })

  async updateCartItem(
    @Param('cartItemId') cartItemId: string,
    @Query('cartId') cartId: string,
    @Query('bookingId') bookingId: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdateAddonCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    const updateDto = { ...dto, cartId, bookingId };
    return this.addonsService.updateAddonInCart(cartItemId, updateDto);
  }

  @Delete('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove add‑on from cart' })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item ID to remove',
    example: '11',
  })
  @ApiQuery({
    name: 'cartId',
    required: false,
    description: 'Cart ID (required if bookingId not provided)',
  })
  @ApiQuery({
    name: 'bookingId',
    required: false,
    description: 'Booking ID (alternative to cartId)',
  })
  async removeCartItem(
    @Param('cartItemId') cartItemId: string,
    @Query('cartId') cartId: string,
    @Query('bookingId') bookingId: string,
  ): Promise<RemoveAddonFromCartResponseDto> {
    const dto: RemoveAddonFromCartDto = { cartItemId, cartId, bookingId };
    return this.addonsService.removeAddonFromCart(dto);
  }
}
