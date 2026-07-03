import {
  CreateProductBaseRateDto,
  ExportRequestDto,
  FindAllProductBaseRatesDto,
  StatusEnum,
  UpdateProductBaseRateDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  type AuthenticatedStaffRequest,
  resolveStaffIdFromRequest,
} from '../../common/auth-request.util';
import { attachExportStaffId } from '../../common/export-staff.util';
import { ProductBaseRateService } from './product-base-rate.service';

@ApiTags('Catalog product base rate')
@Controller('master/catalog/product-base-rates')
export class ProductBaseRateController {
  constructor(private readonly baseRateService: ProductBaseRateService) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create product base rate(s)',
    description:
      'Requires propertyId, categoryId, and subCategoryId with mapping validation. Omit productCodeId to create base rates for all mapped active product codes. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Invalid input or mapping error' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createProductBaseRate(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateProductBaseRateDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.baseRateService.createProductBaseRate(dto, actorStaffId);
  }

  @Get()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get all base rates with search & pagination',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: StatusEnum.ACTIVE })
  @ApiQuery({
    name: 'productCodeId',
    required: false,
    isArray: true,
    type: Number,
    example: [101, 102],
    description:
      'Filter by one or more product code IDs. Supports comma-separated values or repeated query params.',
  })
  @ApiQuery({
    name: 'currencyCode',
    required: false,
    isArray: true,
    type: String,
    example: ['USD', 'INR'],
    description:
      'Filter by one or more currency codes. Supports comma-separated values or repeated query params.',
  })
  @ApiQuery({
    name: 'propertyId',
    required: false,
    isArray: true,
    type: Number,
    example: [1, 2],
    description:
      'Filter by one or more property IDs. Supports comma-separated values or repeated query params.',
  })
  @ApiQuery({
    name: 'categoryId',
    required: false,
    isArray: true,
    type: Number,
    example: [1, 2],
    description:
      'Filter by one or more category IDs. Supports comma-separated values or repeated query params.',
  })
  @ApiQuery({
    name: 'subCategoryId',
    required: false,
    isArray: true,
    type: Number,
    example: [1, 2],
    description:
      'Filter by one or more sub-category IDs. Supports comma-separated values or repeated query params.',
  })
  @ApiQuery({
    name: 'minPrice',
    required: false,
    type: Number,
    example: 0,
    description:
      'Minimum price filter (USD). Returns records whose max rate is at least this value.',
  })
  @ApiQuery({
    name: 'maxPrice',
    required: false,
    type: Number,
    example: 10000,
    description:
      'Maximum price filter (USD). Returns records whose min rate is at most this value.',
  })
  @ApiQuery({
    name: 'effectiveStartDate',
    required: false,
    type: String,
    example: '2025-01-01',
    description:
      'Filter effective period start. Accepts common date formats (YYYY-MM-DD, MM/DD/YYYY, ISO datetime, etc.); normalized server-side.',
  })
  @ApiQuery({
    name: 'effectiveEndDate',
    required: false,
    type: String,
    example: '2025-12-31',
    description:
      'Filter effective period end. Accepts common date formats (YYYY-MM-DD, MM/DD/YYYY, ISO datetime, etc.); normalized server-side.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findAllProductBaseRates(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllProductBaseRatesDto,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.baseRateService.findAllProductBaseRates(query);
  }

  @Get(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get base rate by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findProductBaseRateById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.baseRateService.findProductBaseRateById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update base rate by ID',
    description:
      'Validates property/category/sub-category mapping when productCodeId changes. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateProductBaseRate(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: UpdateProductBaseRateDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.baseRateService.updateProductBaseRate(
      id,
      dto,
      actorStaffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Soft delete base rate by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deleteProductBaseRate(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.baseRateService.deleteProductBaseRate(id, actorStaffId);
  }

  @Put(':id/activate')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Reactivate a soft-deleted base rate',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async activateProductBaseRate(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.baseRateService.activateProductBaseRate(id, actorStaffId);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export product base rates using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllProductBaseRatesDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.baseRateService.export(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
