import {
  AddActivitiesAddonToBookingDto,
  AddActivitiesAddonToCartDto,
  AddActivitiesAddonToCartResponseDto,
  GetActivitiesAddonDetailsDto,
  GetActivitiesAddonDetailsResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  RemoveActivitiesAddonFromCartResponseDto,
  UpdateActivitiesAddonCartDto,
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
import { ActivitiesAddonsService } from './activities-addons.service';

@ApiTags('Activities Addons')
@Controller('master/activities/addons')
export class ActivitiesAddonsController {
  constructor(
    private readonly activitiesAddonsService: ActivitiesAddonsService,
  ) {}

  @Get('list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get activity/add-on listing',
    description:
      'Retrieves a paginated list of available activities and add-ons',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'breakfast',
  })
  @ApiQuery({
    name: 'subCategoryCodes',
    required: false,
    type: [String],
    example: ['ADD_ON'],
  })
  @ApiQuery({
    name: 'activityDate',
    required: false,
    type: String,
    example: '2026-06-15',
  })
  @ApiQuery({ name: 'propertyId', required: false, type: String })
  @ApiQuery({
    name: 'isAdminView',
    required: false,
    type: Boolean,
    default: false,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add-on listing successfully',
    type: GetActivitiesAddonsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid query parameters',
  })
  async getActivitiesAddons(
    @Query(new ValidationPipe({ transform: true })) dto: GetActivitiesAddonsDto,
  ): Promise<GetActivitiesAddonsResponseDto> {
    return this.activitiesAddonsService.getActivitiesAddons(dto);
  }

  @Get('details/:addonId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get activity/add-on details',
    description:
      'Retrieves detailed information about a specific add-on including pricing and availability',
  })
  @ApiParam({
    name: 'addonId',
    description: 'Product ID of the add-on',
    example: '10',
    type: 'string',
  })
  @ApiQuery({
    name: 'activityDate',
    required: false,
    type: String,
    example: '2026-06-15',
  })
  @ApiQuery({
    name: 'isAdminView',
    required: false,
    type: Boolean,
    default: false,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add-on details successfully',
    type: GetActivitiesAddonDetailsResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add-on not found',
  })
  async getActivitiesAddonDetails(
    @Param('addonId') addonId: string,
    @Query(new ValidationPipe({ transform: true }))
    dto: GetActivitiesAddonDetailsDto,
  ): Promise<GetActivitiesAddonDetailsResponseDto> {
    return this.activitiesAddonsService.getActivitiesAddonDetails(addonId, dto);
  }

  @Post('cart')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add activity/add-on to cart',
    description:
      'Adds an activity or add-on to an existing cart session using cartId',
  })
  @ApiBody({
    type: AddActivitiesAddonToCartDto,
    description: 'Add-on selection payload with cart ID and product details',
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
    description: 'Add-on added to cart successfully',
    type: AddActivitiesAddonToCartResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request body or cart is inactive',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Cart or add-on product not found',
  })
  async addActivitiesAddonToCart(
    @Body(new ValidationPipe({ transform: true }))
    dto: AddActivitiesAddonToCartDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.activitiesAddonsService.addActivitiesAddonToCart(dto);
  }

  @Post('booking/cart')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add activity/add-on to booking cart',
    description:
      "Adds an activity or add-on to a booking's associated cart (admin/booking flow)",
  })
  @ApiBody({
    type: AddActivitiesAddonToBookingDto,
    description: 'Add-on selection payload for booking-based admin flow',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          bookingId: '123',
          productId: '10',
          quantity: 2,
          date: '2026-06-15',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Add-on added to booking cart successfully',
    type: AddActivitiesAddonToCartResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request body or booking has no active cart',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Booking or add-on product not found',
  })
  async addActivitiesAddonToBooking(
    @Body(new ValidationPipe({ transform: true }))
    dto: AddActivitiesAddonToBookingDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.activitiesAddonsService.addActivitiesAddonToBooking(dto);
  }

  @Put('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update activity/add-on in cart',
    description:
      'Updates quantity, date, or other details of an existing add-on in the cart',
  })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item ID to update',
    example: '11',
    type: 'string',
  })
  @ApiBody({
    type: UpdateActivitiesAddonCartDto,
    description: 'Update quantity or date for the add-on in cart',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          quantity: 3,
          date: '2026-06-16',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Cart item updated successfully',
    type: AddActivitiesAddonToCartResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Cart item not found',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid update data or cart is inactive',
  })
  async updateActivitiesAddonInCart(
    @Param('cartItemId') cartItemId: string,
    @Body(new ValidationPipe({ transform: true }))
    dto: UpdateActivitiesAddonCartDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.activitiesAddonsService.updateActivitiesAddonInCart(
      cartItemId,
      dto,
    );
  }

  @Delete('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove activity/add-on from cart',
    description: 'Soft-deletes an add-on item from the cart',
  })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item ID to remove',
    example: '11',
    type: 'string',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add-on removed from cart successfully',
    type: RemoveActivitiesAddonFromCartResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Cart item not found',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Cannot remove item - cart is inactive',
  })
  async removeActivitiesAddonFromCart(
    @Param('cartItemId') cartItemId: string,
  ): Promise<RemoveActivitiesAddonFromCartResponseDto> {
    return this.activitiesAddonsService.removeActivitiesAddonFromCart(
      cartItemId,
    );
  }
}
