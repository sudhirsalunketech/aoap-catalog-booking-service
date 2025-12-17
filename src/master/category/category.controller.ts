import {
  CreateCatalogCategoryDto,
  ExportRequestDto,
  FindAllCategoriesDto,
  StatusEnum,
  UpdateCatalogCategoryDto,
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
import { CategoryService } from './category.service';

@ApiTags('Catalog master category')
@Controller('master/catalog/categories')
export class CategoryController {
  constructor(private categoryService: CategoryService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new catalog category' })
  @ApiResponse({
    status: 201,
    description: 'Catalog category created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createCategory(@Body() dto: CreateCatalogCategoryDto) {
    return await this.categoryService.createCategory(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all catalog category with optional search & pagination',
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
    name: 'status',
    required: false,
    example: StatusEnum.ACTIVE,
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog categories retrieved successfully',
  })
  async findAllCategories(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
  ) {
    return await this.categoryService.findAllCategories({
      search,
      page,
      limit,
      status,
    });
  }

  @Get(':id')
  async findCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.categoryService.findCategoryById(id);
  }

  @Put(':id')
  async updateCategoryById(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogCategoryDto,
  ) {
    return await this.categoryService.updateCategory(id, dto);
  }

  @Delete(':id')
  async deleteCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.categoryService.deleteCategory(id);
  }

  @Post('export')
  async export(
    @Query() query: FindAllCategoriesDto,
    @Body() body: ExportRequestDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const payload = await this.categoryService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
