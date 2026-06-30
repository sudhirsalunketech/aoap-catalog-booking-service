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
  @ApiQuery({ name: 'productCodeId', required: false, type: Number })
  @ApiQuery({ name: 'currencyCode', required: false })
  @ApiQuery({ name: 'propertyId', required: false, type: Number })
  @ApiQuery({ name: 'categoryId', required: false, type: Number })
  @ApiQuery({ name: 'subCategoryId', required: false, type: Number })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findAllProductBaseRates(
    @Req() req: AuthenticatedStaffRequest,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
    @Query('productCodeId') productCodeId?: number,
    @Query('currencyCode') currencyCode?: string,
    @Query('propertyId') propertyId?: number,
    @Query('categoryId') categoryId?: number,
    @Query('subCategoryId') subCategoryId?: number,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.baseRateService.findAllProductBaseRates({
      search,
      page,
      limit,
      status,
      productCodeId,
      currencyCode,
      propertyId,
      categoryId,
      subCategoryId,
    });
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
