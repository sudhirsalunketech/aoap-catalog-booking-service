import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { fileUploadConfig } from '../config/config';
import { AddonsService } from './addons.service';
import {
  SaveAddonDto,
  UpdateAddonDto,
  PublishAddonDto,
  GetAddonsDto,
  StatusEnum,
  PublishStatusEnum,
  AddAddonToCartDto,
  AddAddonToCartResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  GetAddonDetailsDto,
  GetAddonDetailsResponseDto,
  UpdateAddonCartDto,
  RemoveAddonFromCartDto,
  DeleteAddonImagesDto,
} from '@aoap/aoap-data-layer';
import {
  type AuthenticatedStaffRequest,
  resolveStaffIdFromRequest,
} from '../common/auth-request.util';
import { toAdminAddonResponse } from './addons-response.util';

@ApiTags('Addons')
@Controller('master/addons')
export class AddonsController {
  constructor(private readonly addonsService: AddonsService) {}

  // ==================== ADMIN CRUD ====================

  @Post()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create or update add‑on',
    description:
      'Single endpoint for create and update. Omit productId to create. Pass productId to update. Requires propertyId, categoryId, subCategoryId, productCode and maxPeople; optional addonName and description are saved to the database. propertyId, categoryId and subCategoryId must match the product code master mapping (same validation as catalog basic info). On update, isPublished is only changed when the add-on is already published; drafts stay unpublished. Use PUT /{id}/publish to publish. Requires staff/admin Bearer JWT.',
  })
  @ApiBody({
    type: SaveAddonDto,
    description:
      'Add-on save payload. Create: omit productId. Update: pass productId. propertyId, categoryId, subCategoryId, productCode and maxPeople are required. addonName and description are optional.',
    examples: {
      create: {
        summary: 'Create add-on',
        description:
          'Omit productId. Use when productCode does not yet belong to an add-on. Returns 201 Created.',
        value: {
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          addonName: 'Premium Helmet',
          maxPeople: 4,
          description: 'High quality helmet',
        },
      },
      update: {
        summary: 'Update add-on',
        description: 'Pass productId of the add-on to update. Returns 200 OK.',
        value: {
          productId: 48,
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          addonName: 'Deluxe Helmet',
          maxPeople: 6,
          description: 'Deluxe high quality helmet',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Add-on created successfully',
    schema: {
      example: {
        success: true,
        message: 'Addon created successfully',
        data: {
          productId: 48,
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          name: 'Premium Helmet',
          maxPeople: 4,
          description: 'High quality helmet',
          isActive: true,
          isPublished: 0,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add-on updated successfully',
    schema: {
      example: {
        success: true,
        message: 'Addon updated successfully',
        data: {
          productId: 48,
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          name: 'Deluxe Helmet',
          maxPeople: 6,
          description: 'Deluxe high quality helmet',
          isActive: true,
          isPublished: 1,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Invalid request body, missing product code, invalid property/category/sub-category mapping, product not found, product code already exists, or productId missing for update',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Addon with productId not found in database',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async save(
    @Req() req: AuthenticatedStaffRequest,
    @Res({ passthrough: true }) res: Response,
    @Body(new ValidationPipe({ transform: true })) dto: SaveAddonDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const { data, action } = await this.addonsService.createOrUpdate(
      dto,
      actorStaffId,
    );
    res.status(action === 'created' ? HttpStatus.CREATED : HttpStatus.OK);
    return {
      success: true,
      message:
        action === 'created'
          ? 'Addon created successfully'
          : 'Addon updated successfully',
      data: toAdminAddonResponse(data),
    };
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all add‑ons',
    description:
      'Retrieves a paginated list of all standalone add‑ons (admin view). Public endpoint.',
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
    description: 'Items per page (default 10)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
    description: 'Filter by active status (active, inactive, all)',
  })
  @ApiQuery({
    name: 'publishStatus',
    required: false,
    enum: PublishStatusEnum,
    example: PublishStatusEnum.ALL,
    description:
      'Filter by publish status (published, unpublished, all). Unpublished = draft (isPublished 0).',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns add‑ons listing successfully',
    schema: {
      example: {
        success: true,
        message: 'Addons fetched successfully',
        data: [
          {
            productId: 48,
            productCode: 'ADDON_001',
            name: 'Premium Helmet',
            maxPeople: 4,
            description: 'High quality helmet',
            isActive: true,
            isPublished: 1,
            imageUrls: ['https://example.com/helmet.jpg'],
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid query parameters',
  })
  async findAll(
    @Query(new ValidationPipe({ transform: true })) dto: GetAddonsDto,
  ) {
    const result = await this.addonsService.findAll(dto);
    return {
      success: true,
      message: 'Addons fetched successfully',
      data: result.data.map(toAdminAddonResponse),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  @Patch('images')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @UseInterceptors(FilesInterceptor('images', fileUploadConfig.maxImages))
  @ApiOperation({
    summary: 'Upload and append images to existing add-on',
    description:
      'Uploads images to S3 and appends them to the add-on. Staff name for updatedBy is resolved from the Bearer JWT.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productId: { type: 'number', example: 48 },
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: ['productId', 'images'],
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Images uploaded successfully',
    schema: {
      example: {
        success: true,
        message: 'Images uploaded successfully',
        totalImages: 2,
        images: [
          'https://example-bucket.s3.amazonaws.com/public/catalog/addons/sample-1.jpg',
          'https://example-bucket.s3.amazonaws.com/public/catalog/addons/sample-2.jpg',
        ],
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add-on not found',
  })
  async uploadImages(
    @Req() req: AuthenticatedStaffRequest,
    @Body('productId') productId: number,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (!productId) {
      throw new BadRequestException('productId is required');
    }

    if (!files?.length) {
      throw new BadRequestException('No images uploaded');
    }

    const actorStaffId = resolveStaffIdFromRequest(req);
    return this.addonsService.addProductImages(
      Number(productId),
      files,
      actorStaffId,
    );
  }

  @Delete('images')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete one or more add-on images',
    description:
      'Removes images from S3 and the add-on record. Pass imageUrls as an array. Staff name for updatedBy is resolved from the Bearer JWT.',
  })
  @ApiBody({ type: DeleteAddonImagesDto })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Image(s) deleted successfully',
    schema: {
      example: {
        success: true,
        message: 'Deleted 2 images successfully',
        deletedCount: 2,
        images: [
          'https://example-bucket.s3.amazonaws.com/public/catalog/addons/sample-3.jpg',
        ],
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add-on not found',
  })
  async deleteImages(
    @Req() req: AuthenticatedStaffRequest,
    @Body(new ValidationPipe({ transform: true })) dto: DeleteAddonImagesDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return this.addonsService.deleteProductImages(
      dto.productId,
      dto.imageUrls,
      actorStaffId,
    );
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get add‑on by ID',
    description:
      'Retrieves detailed information about a specific add‑on (admin view). Public endpoint.',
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
    schema: {
      example: {
        success: true,
        message: 'Addon fetched successfully',
        data: {
          productId: 48,
          productCode: 'ADDON_001',
          name: 'Premium Helmet',
          isActive: true,
          imageUrls: ['https://example.com/helmet.jpg'],
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  async findOne(@Param('id') id: string) {
    const data = await this.addonsService.findOne(parseInt(id));
    return {
      success: true,
      message: 'Addon fetched successfully',
      data: toAdminAddonResponse(data),
    };
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update add‑on (legacy)',
    description:
      'Updates an existing add-on by ID. Requires propertyId, categoryId and subCategoryId (must match product code master mapping). Prefer POST /api/master/addons with productCode for create/update in one endpoint.',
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
      update: {
        summary: 'Update add-on by ID',
        value: {
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          addonName: 'Deluxe Helmet',
          maxPeople: 6,
          description: 'Deluxe high quality helmet',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add‑on updated successfully',
    schema: {
      example: {
        success: true,
        message: 'Addon updated successfully',
        data: {
          productId: 48,
          propertyId: 1,
          categoryId: 5,
          subCategoryId: 10,
          productCode: 'ADDON_001',
          name: 'Deluxe Helmet',
          maxPeople: 6,
          description: 'Deluxe high quality helmet',
          isActive: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Invalid update data or property/category/sub-category mapping does not match product code',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async update(
    @Req() req: AuthenticatedStaffRequest,
    @Res({ passthrough: true }) res: Response,
    @Param('id') id: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdateAddonDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.addonsService.update(
      parseInt(id),
      dto,
      actorStaffId,
    );
    res.status(HttpStatus.OK);
    return {
      success: true,
      message: 'Addon updated successfully',
      data: toAdminAddonResponse(data),
    };
  }

  @Put(':id/publish')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Publish or unpublish add‑on',
    description:
      'Updates add-on publish status. Pass isPublished=1 to publish or isPublished=0 to unpublish. Requires staff/admin Bearer JWT.',
  })
  @ApiParam({
    name: 'id',
    description: 'Add‑on ID (product ID)',
    example: '48',
    type: 'number',
  })
  @ApiQuery({
    name: 'isPublished',
    required: false,
    example: 1,
    description: '1 = publish, 0 = unpublish',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add-on publish status updated successfully',
    schema: {
      example: {
        success: true,
        message: 'Addon published successfully',
        data: {
          productId: 48,
          productCode: 'ADDON_001',
          name: 'Premium Helmet',
          isPublished: 1,
          isActive: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add-on not found',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Cannot publish an inactive add-on',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async publish(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query(new ValidationPipe({ transform: true })) dto: PublishAddonDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const isPublished = dto.isPublished ?? 1;
    const data = await this.addonsService.publish(
      id,
      isPublished,
      actorStaffId,
    );
    return {
      success: true,
      message:
        isPublished === 1
          ? 'Addon published successfully'
          : 'Addon unpublished successfully',
      data: toAdminAddonResponse(data),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete add‑on (soft delete)',
    description:
      'Soft deletes an add‑on by setting isActive = false. Resolves staff/admin from Bearer JWT — same auth pattern as GET /api/booking/my-bookings.',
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
        success: true,
        message: 'Addon deleted successfully',
        data: {
          deleted: true,
          message: 'Addon "Premium Helmet" has been successfully deactivated',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async delete(@Req() req: AuthenticatedStaffRequest, @Param('id') id: string) {
    resolveStaffIdFromRequest(req);
    const data = await this.addonsService.delete(parseInt(id));
    return { success: true, message: 'Addon deleted successfully', data };
  }

  @Put('restore/:id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Restore a soft‑deleted add‑on',
    description:
      'Restores a previously soft‑deleted add‑on by setting isActive = true. Resolves staff/admin from Bearer JWT — same auth pattern as GET /api/booking/my-bookings.',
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
        success: true,
        message: 'Addon restored successfully',
        data: {
          message: 'Addon "Deluxe Helmet" is now active',
          data: {
            productId: 48,
            productCode: 'ADDON_001',
            name: 'Deluxe Helmet',
            isActive: true,
          },
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Add‑on not found or already active',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async restore(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    const data = await this.addonsService.restore(parseInt(id));
    return {
      success: true,
      message: 'Addon restored successfully',
      data: {
        message: data.message,
        data: toAdminAddonResponse(data.data),
      },
    };
  }

  // ==================== CUSTOMER‑FACING ACTIVITIES ADD‑ONS ====================

  @Get('activities-addons/list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activities listing of add‑ons',
    description:
      'Retrieves a paginated list of add‑ons with real‑time pricing and filters. Public endpoint.',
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
    description:
      'Filter by property ID. Skipped when not passed, empty, or --.',
  })
  @ApiQuery({
    name: 'subCategoryCodes',
    required: false,
    type: [String],
    description:
      'Filter by sub-category codes (comma-separated or array). Skipped when not passed, empty, or --.',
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
    name: 'publishStatus',
    required: false,
    enum: PublishStatusEnum,
    example: PublishStatusEnum.PUBLISHED,
    description:
      'Filter by publish status. Default published returns active published add-ons only; all includes inactive/unpublished (admin preview).',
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
  ) {
    const result = await this.addonsService.getActivitiesAddons(dto);
    return {
      status: true,
      message: 'Activities addons list fetched successfully',
      data: result.data,
    };
  }

  @Get('activities-addons/:addonId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activities details of a specific add‑on',
    description:
      'Retrieves full details of an add‑on including pricing, policy snapshot, attributes, and images. Public endpoint.',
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
    name: 'publishStatus',
    required: false,
    enum: PublishStatusEnum,
    example: PublishStatusEnum.PUBLISHED,
    description:
      'Filter by publish status. Default published returns active published add-ons only; all includes inactive/unpublished (admin preview).',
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
  ) {
    const result = await this.addonsService.getActivitiesAddonDetails(
      addonId,
      dto,
    );
    return {
      status: true,
      message: 'Activities addon details fetched successfully',
      data: result.data,
    };
  }

  // ==================== CART OPERATIONS ====================

  @Post('add-to-cart')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add add‑on to cart',
    description: 'Adds an add‑on to an existing cart session. Public endpoint.',
  })
  @ApiBody({
    type: AddAddonToCartDto,
    description: 'Add‑on selection payload with cart ID and product details',
    examples: {
      default: {
        summary: 'Example request',
        value: {
          cartId: '22',
          addonId: 43,
          unitId: '69',
          quantity: 2,
          date: '2026-06-23',
          guestsCount: 2,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Add‑on added to cart successfully',
    type: AddAddonToCartResponseDto,
    schema: {
      example: {
        status: true,
        message: 'Addon added to cart successfully',
        data: {
          item: {
            cartItemId: '585',
            cartId: '22',
            productId: '43',
            name: 'Fishing Charter',
            productName: 'Fishing Charter',
            selectedDate: '2026-06-23',
            quantity: 2,
            totalPrice: 0,
            currencyCode: 'USD',
            pricingSource: 'NO_PRICE_FOUND',
          },
          summary: {
            cartId: '22',
            currencyCode: 'USD',
            itemCount: 2,
            subtotal: 0,
            taxAmount: 0,
            totalAmount: 0,
          },
        },
      },
    },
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
  ) {
    const data = await this.addonsService.addAddonToCart(dto);
    return { status: true, message: 'Addon added to cart successfully', data };
  }

  @Put('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update add‑on in cart',
    description: 'Updates an add‑on cart line item. Public endpoint.',
  })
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
    name: 'bookingId',
    required: false,
    description: 'Booking ID (alternative to cartId)',
  })
  @ApiBody({
    type: UpdateAddonCartDto,
    description: 'Update quantity or date',
    examples: {
      default: {
        summary: 'Update addon quantity and date',
        value: {
          cartId: '22',
          unitId: '69',
          quantity: 3,
          date: '2026-06-23',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Add‑on cart item updated successfully',
    type: AddAddonToCartResponseDto,
    schema: {
      example: {
        status: true,
        message: 'Cart item updated successfully',
        data: {
          item: {
            cartItemId: '585',
            cartId: '22',
            productId: '43',
            name: 'Fishing Charter',
            productName: 'Fishing Charter',
            selectedDate: '2026-06-23',
            quantity: 3,
            totalPrice: 0,
            currencyCode: 'USD',
            pricingSource: 'NO_PRICE_FOUND',
          },
          summary: {
            cartId: '22',
            currencyCode: 'USD',
            itemCount: 2,
            subtotal: 0,
            taxAmount: 0,
            totalAmount: 0,
          },
        },
      },
    },
  })
  async updateCartItem(
    @Param('cartItemId') cartItemId: string,
    @Query('cartId') cartId: string,
    @Query('bookingId') bookingId: string,
    @Body(new ValidationPipe({ transform: true })) dto: UpdateAddonCartDto,
  ) {
    const updateDto = { ...dto, cartId, bookingId };
    const data = await this.addonsService.updateAddonInCart(
      cartItemId,
      updateDto,
    );
    return { status: true, message: 'Cart item updated successfully', data };
  }

  @Delete('cart/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove add‑on from cart',
    description:
      'Permanently removes an add-on cart line and its charges. Recalculates cart pricing.',
  })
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
  ) {
    const dto: RemoveAddonFromCartDto = { cartItemId, cartId, bookingId };
    const data = await this.addonsService.removeAddonFromCart(dto);
    return { status: true, message: 'Cart item removed successfully', data };
  }
}
