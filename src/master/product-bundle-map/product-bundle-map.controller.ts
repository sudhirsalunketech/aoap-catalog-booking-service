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
} from '@nestjs/common';
import { ProductBundleMapService } from './product-bundle-map.service';
import {
  CreateProductBundleMapDto,
  FindProductBundleMapDto,
  UpdateProductBundleMapDto,
} from '@aoap/aoap-data-layer';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';

@ApiTags('Catalog Product Bundle Map')
@Controller('master/catalog/product-bundle-maps')
export class ProductBundleMapController {
  constructor(
    private readonly productBundleMapService: ProductBundleMapService,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a product to a bundle' })
  async createProductBundleMap(@Body() dto: CreateProductBundleMapDto) {
    return this.productBundleMapService.createProductBundleMap(dto);
  }

  @Put()
  @HttpCode(201)
  @ApiOperation({ summary: 'Update a product to a bundle' })
  async updateProductBundleMap(@Body() dto: UpdateProductBundleMapDto) {
    return this.productBundleMapService.updateProductBundleMap(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all product bundle mappings with filters & pagination',
  })
  @ApiQuery({ name: 'bundleItemId', required: false, type: String })
  @ApiQuery({ name: 'productId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAllBundleMappings(@Query() dto: FindProductBundleMapDto) {
    return this.productBundleMapService.getAllBundleMappings(dto);
  }

  @Delete('bundle/:productId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove product bundle mappings' })
  async deleteProductBundleMap(@Param('productId') productId: string) {
    return this.productBundleMapService.deleteProductBundleMap(productId);
  }
}
