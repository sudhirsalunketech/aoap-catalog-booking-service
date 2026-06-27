import {
  CreateProductCodeMasterDto,
  ExportRequestDto,
  FindAllProductCodesDto,
  StatusEnum,
  UpdateProductCodeMasterDto,
} from '@aoap/aoap-data-layer';
import {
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
import { ProductCodeMasterService } from './product-code-master.service';

@ApiTags('Catalog product code master')
@Controller('master/catalog/product-codes')
export class ProductCodeMasterController {
  constructor(
    private readonly productCodeMasterService: ProductCodeMasterService,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a new product code master entry',
    description:
      'Requires propertyId, categoryId, and subCategoryId with mapping validation. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 201,
    description: 'Product code master created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createProductCodeMaster(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateProductCodeMasterDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.productCodeMasterService.createProductCodeMaster(
      dto,
      actorStaffId,
    );
  }

  @Get()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary:
      'Get all product code master entries with optional search & pagination',
    description: 'Requires staff/admin Bearer JWT.',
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
  @ApiQuery({
    name: 'propertyId',
    required: false,
    example: 1,
    description: 'Filter by property ID',
  })
  @ApiQuery({
    name: 'categoryId',
    required: false,
    example: 1,
    description: 'Filter by category ID',
  })
  @ApiQuery({
    name: 'subCategoryId',
    required: false,
    example: 1,
    description: 'Filter by sub-category ID',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findAllProductCodesMaster(
    @Req() req: AuthenticatedStaffRequest,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
    @Query('propertyId') propertyId?: number,
    @Query('categoryId') categoryId?: number,
    @Query('subCategoryId') subCategoryId?: number,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.productCodeMasterService.findAllProductCodesMaster({
      search,
      page,
      limit,
      status,
      propertyId,
      categoryId,
      subCategoryId,
    });
  }

  @Get(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get a product code master by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async findProductCodeMasterById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    resolveStaffIdFromRequest(req);
    return await this.productCodeMasterService.findProductCodeMasterById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update a product code master by ID',
    description:
      'Requires propertyId with category/sub-category mapping validation. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateProductCodeMaster(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductCodeMasterDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.productCodeMasterService.updateProductCodeMaster(
      id,
      dto,
      actorStaffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete a product code master by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deleteProductCodeMaster(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.productCodeMasterService.deleteProductCodeMaster(
      id,
      actorStaffId,
    );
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
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export product codes using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllProductCodesDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.productCodeMasterService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
