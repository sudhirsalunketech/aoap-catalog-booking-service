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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ProductPriceMatrixService } from './product-price-matrix.service';
import {
  CreateProductPriceMatrixDto,
  UpdateProductPriceMatrixDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Catalog product price matrix')
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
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
  @ApiQuery({ name: 'inactive', required: false, example: false })
  @ApiQuery({ name: 'productCodeId', required: false, type: Number })
  @ApiQuery({ name: 'dayType', required: false, enum: ['WEEKDAY', 'WEEKEND'] })
  @ApiQuery({ name: 'currencyCode', required: false })
  async findAllProductPriceMatrices(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('inactive') inactive?: boolean,
    @Query('productCodeId') productCodeId?: number,
    @Query('dayType') dayType?: 'WEEKDAY' | 'WEEKEND',
    @Query('currencyCode') currencyCode?: string,
  ) {
    return await this.priceMatrixService.findAllProductPriceMatrices({
      search,
      page,
      limit,
      inactive,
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
}
