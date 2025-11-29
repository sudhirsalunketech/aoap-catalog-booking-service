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
  async addProductToBundle(@Body() dto: CreateProductBundleMapDto) {
    return this.productBundleMapService.addProductToBundle(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all bundle-product mappings with filters & pagination',
  })
  @ApiQuery({ name: 'bundleItemId', required: false, type: String })
  @ApiQuery({ name: 'productId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getBundleMappings(@Query() dto: FindProductBundleMapDto) {
    return this.productBundleMapService.getBundleMappings(dto);
  }

  @Delete('bundle/:bundleItemId/product/:productId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove a product from a bundle' })
  async deleteProductFromBundle(
    @Param('bundleItemId') bundleItemId: string,
    @Param('productId') productId: string,
  ) {
    return this.productBundleMapService.deleteProductBundleMap(
      bundleItemId,
      productId,
    );
  }
}
