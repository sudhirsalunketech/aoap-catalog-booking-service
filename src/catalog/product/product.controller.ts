import {
  ExportRequestDto,
  FindAllProductUnitsDto,
  GetProductMasterListDto,
} from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ProductService } from './product.service';

@ApiTags('Products')
@Controller('master/catalog/products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get('masters')
  async getProductMaster(@Query() dto: GetProductMasterListDto) {
    return this.productService.getProductMaster(dto);
  }

  @Get('units')
  async getProductUnits(@Query() dto: FindAllProductUnitsDto) {
    return this.productService.getProductUnits(dto);
  }

  @Post('units/export')
  async export(
    @Query() query: FindAllProductUnitsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.productService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
