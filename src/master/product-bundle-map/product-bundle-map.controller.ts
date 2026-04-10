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
  StatusEnum,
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
  @ApiOperation({ summary: 'Add product bundle items mappings' })
  async createProductBundleMap(@Body() dto: CreateProductBundleMapDto) {
    return this.productBundleMapService.createProductBundleMap(dto);
  }

  @Put()
  @HttpCode(201)
  @ApiOperation({ summary: 'Update product bundle items mappings' })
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
  @ApiQuery({ name: 'status', required: false, type: StatusEnum.ACTIVE })
  async getAllBundleMappings(@Query() dto: FindProductBundleMapDto) {
    return this.productBundleMapService.getAllBundleMappings(dto);
  }

  @Delete('product/:productId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete all product bundle items mappings' })
  async deleteProductBundleMap(
    @Param('productId') productId: string,
  ): Promise<{
    success: boolean;
    message: string;
    data: unknown;
  }> {
    return this.productBundleMapService.deleteProductBundleMap(productId);
  }

  @Get('product/:productId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Get product bundle items mappings' })
  async findProductBundleMapById(@Param('productId') productId: string) {
    return this.productBundleMapService.findProductBundleMapById(productId);
  }
}
