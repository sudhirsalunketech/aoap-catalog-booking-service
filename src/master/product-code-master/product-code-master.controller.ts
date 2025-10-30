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
import { ProductCodeMasterService } from './product-code-master.service';
import {
  CreateProductCodeMasterDto,
  UpdateProductCodeMasterDto,
} from '@aoap/aoap-data-layer';

@ApiTags('Catalog product code master')
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
@Controller('master/catalog/product-code-masters')
export class ProductCodeMasterController {
  constructor(
    private readonly productCodeMasterService: ProductCodeMasterService,
  ) { }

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
    description: 'Page number for pagination',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    example: 10,
    description: 'Number of records per page',
  })
  @ApiQuery({
    name: 'inactive',
    required: false,
    example: false,
    description: 'Whether to include inactive records',
  })
  async findAll(
    @Query('search') search?: string,
    @Query('page', ParseIntPipe) page: number = 1,
    @Query('limit', ParseIntPipe) limit: number = 10,
    @Query('inactive') inactive: boolean = false,
  ) {
    return await this.productCodeMasterService.findAll({
      search,
      page,
      limit,
      inactive,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product code master by ID' })
  async findById(@Param('id', ParseIntPipe) id: number) {
    return await this.productCodeMasterService.findById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a product code master by ID' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductCodeMasterDto,
  ) {
    return await this.productCodeMasterService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a product code master by ID' })
  async remove(@Param('id', ParseIntPipe) id: number) {
    return await this.productCodeMasterService.remove(id);
  }

  @Put(':id/publish')
  @ApiOperation({ summary: 'Publish or unpublish a product code master by ID' })
  @ApiQuery({
    name: 'isPublished',
    required: false,
    example: 1,
    description: '1 = publish, 0 = unpublish',
  })
  async publishById(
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
  async publishByCode(
    @Param('code') code: string,
    @Query('isPublished') isPublished: number = 1,
  ) {
    return await this.productCodeMasterService.publishProductCodeMasterByCode(
      code,
      isPublished,
    );
  }
}
