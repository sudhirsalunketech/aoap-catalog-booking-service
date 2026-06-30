import {
  CreateProductUnitsDto,
  ExportRequestDto,
  FindAllProductUnitsDto,
  GetProductMasterListDto,
  UpdateProductUnitDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';
import { ProductService } from './product.service';

@ApiTags('Products')
@Controller('master/catalog/products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get('')
  async getProductMaster(@Query() dto: GetProductMasterListDto) {
    return this.productService.getProductMaster(dto);
  }

  @Get('units')
  async getProductUnits(@Query() dto: FindAllProductUnitsDto) {
    return this.productService.getProductUnits(dto);
  }

  @Post('units/multiple')
  async createProductUnits(@Body() dto: CreateProductUnitsDto) {
    return this.productService.createMultipleProductUnits(dto);
  }

  @Put('units/:unitId')
  async updateProductUnit(
    @Param('unitId') unitId: number,
    @Body() dto: UpdateProductUnitDto,
  ) {
    return this.productService.updateProductUnit(unitId, dto);
  }

  @Delete('units/:unitId')
  async deleteProductUnit(@Param('unitId') unitId: number) {
    return this.productService.deleteProductUnit(unitId);
  }

  @Post('units/export')
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllProductUnitsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.productService.export(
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
