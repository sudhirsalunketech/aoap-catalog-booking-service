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
import { ProductPriceMatrixService } from './product-price-matrix.service';

@ApiTags('Catalog product price matrix')
@Controller('master/catalog/product-price-matrices')
export class ProductPriceMatrixController {
  constructor(private readonly priceMatrixService: ProductPriceMatrixService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new product price matrix' })
  @ApiResponse({ status: 201, description: 'Created' })
  async createProductPriceMatrix(@Body() dto: CreateProductPriceMatrixDto) {
    return await this.priceMatrixService.createProductPriceMatrix(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all price matrices with search & pagination' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: 'active' })
  @ApiQuery({ name: 'productCodeId', required: false, type: Number })
  @ApiQuery({ name: 'dayType', required: false, enum: ['WEEKDAY', 'WEEKEND'] })
  @ApiQuery({ name: 'currencyCode', required: false })
  async findAllProductPriceMatrices(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
    @Query('productCodeId') productCodeId?: number,
    @Query('dayType') dayType?: DayTypeEnum,
    @Query('currencyCode') currencyCode?: string,
  ) {
    return await this.priceMatrixService.findAllProductPriceMatrices({
      search,
      page,
      limit,
      status,
      productCodeId,
      dayType,
      currencyCode,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get price matrix by ID' })
  async findProductPriceMatrixById(@Param('id') id: string) {
    return await this.priceMatrixService.findProductPriceMatrixById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update price matrix by ID' })
  async updateProductPriceMatrix(
    @Param('id') id: string,
    @Body() dto: UpdateProductPriceMatrixDto,
  ) {
    return await this.priceMatrixService.updateProductPriceMatrix(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete price matrix by ID' })
  async deleteProductPriceMatrix(@Param('id') id: string) {
    return await this.priceMatrixService.deleteProductPriceMatrix(id);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Reactivate a soft-deleted price matrix' })
  async activateProductPriceMatrix(@Param('id') id: string) {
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
    const payload = await this.priceMatrixService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
