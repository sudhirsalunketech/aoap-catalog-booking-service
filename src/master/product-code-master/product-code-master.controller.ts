import {
  CreateProductCodeMasterDto,
  ExportRequestDto,
  FindAllProductCodesDto,
  StatusEnum,
  UpdateProductCodeMasterDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ProductCodeMasterService } from './product-code-master.service';

@ApiTags('Catalog product code master')
@Controller('master/catalog/product-codes')
export class ProductCodeMasterController {
  constructor(
    private readonly productCodeMasterService: ProductCodeMasterService,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new product code master entry' })
  @ApiResponse({
    status: 201,
    description: 'Product code master created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createProductCodeMaster(@Body() dto: CreateProductCodeMasterDto) {
    return await this.productCodeMasterService.createProductCodeMaster(dto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Get all product code master entries with optional search & pagination',
  })
  @ApiQuery({ name: 'search', required: false, description: 'Search keyword' })
  @ApiQuery({
    name: 'page',
    required: false,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    example: 10,
  })
  @ApiQuery({
    name: 'status',
    required: false,
    example: StatusEnum.ACTIVE,
  })
  async findAllProductCodesMaster(
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
  ) {
    return await this.productCodeMasterService.findAllProductCodesMaster({
      search,
      page,
      limit,
      status,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product code master by ID' })
  async findProductCodeMasterById(@Param('id', ParseIntPipe) id: number) {
    return await this.productCodeMasterService.findProductCodeMasterById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a product code master by ID' })
  async updateProductCodeMaster(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductCodeMasterDto,
  ) {
    return await this.productCodeMasterService.updateProductCodeMaster(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a product code master by ID' })
  async deleteProductCodeMaster(@Param('id', ParseIntPipe) id: number) {
    return await this.productCodeMasterService.deleteProductCodeMaster(id);
  }

  @Put(':id/publish')
  @ApiOperation({ summary: 'Publish or unpublish a product code master by ID' })
  @ApiQuery({
    name: 'isPublished',
    required: false,
    example: 1,
    description: '1 = publish, 0 = unpublish',
  })
  async publishProductCodeMaster(
    @Param('id', ParseIntPipe) id: number,
    @Query('isPublished') isPublished: number = 1,
  ) {
    return await this.productCodeMasterService.publishProductCodeMaster(
      id,
      isPublished,
    );
  }

  @Put('code/:code/publish')
  @ApiOperation({
    summary: 'Publish or unpublish a product code master by product code',
  })
  @ApiQuery({
    name: 'isPublished',
    required: false,
    example: 1,
    description: '1 = publish, 0 = unpublish',
  })
  async publishProductCodeMasterByCode(
    @Param('code') code: string,
    @Query('isPublished') isPublished: number = 1,
  ) {
    return await this.productCodeMasterService.publishProductCodeMasterByCode(
      code,
      isPublished,
    );
  }

  @Post('export')
  @ApiOperation({
    summary: 'Export product codes using same filters as list API',
  })
  async export(
    @Query() query: FindAllProductCodesDto,
    @Body() body: ExportRequestDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const payload = await this.productCodeMasterService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
