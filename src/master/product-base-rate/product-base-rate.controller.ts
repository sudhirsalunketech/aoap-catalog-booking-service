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
import { ProductBaseRateService } from './product-base-rate.service';
import {
  CreateProductBaseRateDto,
  UpdateProductBaseRateDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Catalog product base rate')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth('JWT-auth')
@Controller('master/catalog/product-base-rates')
export class ProductBaseRateController {
  constructor(private readonly baseRateService: ProductBaseRateService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new product base rate' })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Invalid input' })
  async createProductBaseRate(@Body() dto: CreateProductBaseRateDto) {
    return await this.baseRateService.createProductBaseRate(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all base rates with search & pagination' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'inactive', required: false, example: false })
  @ApiQuery({ name: 'productCodeId', required: false, type: Number })
  @ApiQuery({ name: 'currencyCode', required: false })
  async findAllProductBaseRates(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('inactive') inactive?: boolean,
    @Query('productCodeId') productCodeId?: number,
    @Query('currencyCode') currencyCode?: string,
  ) {
    return await this.baseRateService.findAllProductBaseRates({
      search,
      page,
      limit,
      inactive,
      productCodeId,
      currencyCode,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get base rate by ID' })
  async findProductBaseRateById(@Param('id') id: string) {
    return await this.baseRateService.findProductBaseRateById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update base rate by ID' })
  async updateProductBaseRate(
    @Param('id') id: string,
    @Body() dto: UpdateProductBaseRateDto,
  ) {
    return await this.baseRateService.updateProductBaseRate(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete base rate by ID' })
  async deleteProductBaseRate(@Param('id') id: string) {
    return await this.baseRateService.deleteProductBaseRate(id);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Reactivate a soft-deleted base rate' })
  async activateProductBaseRate(@Param('id') id: string) {
    return await this.baseRateService.activateProductBaseRate(id);
  }
}
