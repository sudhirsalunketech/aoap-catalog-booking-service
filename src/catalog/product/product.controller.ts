import {
  ExportRequestDto,
  FindAllProductUnitsDto,
} from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ProductService } from './product.service';

@ApiTags('Catalog Product Units')
@Controller('master/catalog/products/units')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get()
  async getProductUnits(@Query() dto: FindAllProductUnitsDto) {
    return this.productService.getProductUnits(dto);
  }

  @Post('export')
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
