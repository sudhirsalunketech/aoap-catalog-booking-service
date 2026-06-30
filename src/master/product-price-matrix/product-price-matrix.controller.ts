import {
  CreateProductPriceMatrixDto,
  DayTypeEnum,
  ExportRequestDto,
  FindProductPriceMatrixDto,
  StatusEnum,
  UpdateProductPriceMatrixDto,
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
import { ProductPriceMatrixService } from './product-price-matrix.service';

@ApiTags('Catalog product price matrix')
@Controller('master/catalog/product-price-matrices')
export class ProductPriceMatrixController {
  constructor(private readonly priceMatrixService: ProductPriceMatrixService) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a new product price matrix',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createProductPriceMatrix(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateProductPriceMatrixDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.createProductPriceMatrix(
      dto,
      actorStaffId,
    );
  }

  @Get()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get all price matrices with search & pagination',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: 'active' })
  @ApiQuery({ name: 'productCodeId', required: false, type: Number })
  @ApiQuery({ name: 'propertyId', required: false, type: Number })
  @ApiQuery({ name: 'categoryId', required: false, type: Number })
  @ApiQuery({ name: 'subCategoryId', required: false, type: Number })
  @ApiQuery({ name: 'dayType', required: false, enum: ['WEEKDAY', 'WEEKEND'] })
  @ApiQuery({ name: 'currencyCode', required: false })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findAllProductPriceMatrices(
    @Req() req: AuthenticatedStaffRequest,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
    @Query('productCodeId') productCodeId?: number,
    @Query('propertyId') propertyId?: number,
    @Query('categoryId') categoryId?: number,
    @Query('subCategoryId') subCategoryId?: number,
    @Query('dayType') dayType?: DayTypeEnum,
    @Query('currencyCode') currencyCode?: string,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.findAllProductPriceMatrices({
      search,
      page,
      limit,
      status,
      productCodeId,
      propertyId,
      categoryId,
      subCategoryId,
      dayType,
      currencyCode,
    });
  }

  @Get(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get price matrix by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findProductPriceMatrixById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.findProductPriceMatrixById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update price matrix by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateProductPriceMatrix(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: UpdateProductPriceMatrixDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.updateProductPriceMatrix(
      id,
      dto,
      actorStaffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Soft delete price matrix by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deleteProductPriceMatrix(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.deleteProductPriceMatrix(
      id,
      actorStaffId,
    );
  }

  @Put(':id/activate')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Reactivate a soft-deleted price matrix',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async activateProductPriceMatrix(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.priceMatrixService.activateProductPriceMatrix(id);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export product price matrices using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindProductPriceMatrixDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.priceMatrixService.export(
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
