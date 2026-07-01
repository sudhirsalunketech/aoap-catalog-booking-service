import {
  CreateCatalogCategoryDto,
  ExportRequestDto,
  FindAllCategoriesDto,
  StatusEnum,
  BooleanFilterEnum,
  UpdateCatalogCategoryDto,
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
import { attachExportStaffId } from '../../common/export-staff.util';
import { CategoryService } from './category.service';

@ApiTags('Catalog master category')
@Controller('master/catalog/categories')
export class CategoryController {
  constructor(private categoryService: CategoryService) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a new catalog category',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 201,
    description: 'Catalog category created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createCategory(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateCatalogCategoryDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.categoryService.createCategory(dto, actorStaffId);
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
    description:
      'Filter by status. Single value only: active, inactive, or all.',
  })
  @ApiQuery({
    name: 'propertyId',
    required: false,
    description:
      'Filter by one or more property IDs. Comma-separated or repeated query params. Skipped when not passed, empty, or --.',
  })
  @ApiQuery({
    name: 'isSystemDefined',
    required: false,
    enum: BooleanFilterEnum,
    example: BooleanFilterEnum.ALL,
    description:
      'Filter by system-defined flag. Single value only: true, false, or all.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog categories retrieved successfully',
  })
  async findAllCategories(@Query() query: FindAllCategoriesDto) {
    return await this.categoryService.findAllCategories(query);
  }

  @Get(':id')
  async findCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.categoryService.findCategoryById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update catalog category by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog category updated successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateCategoryById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogCategoryDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.categoryService.updateCategory(id, dto, actorStaffId);
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete catalog category by ID',
    description: 'Soft deletes a category. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog category deleted successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deleteCategoryById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.categoryService.deleteCategory(id, actorStaffId);
  }

  @Put('restore/:id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Restore a soft-deleted catalog category',
    description:
      'Restores a previously soft-deleted category by setting isActive = true. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog category restored successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Category not found or already active',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async restoreCategoryById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.categoryService.restoreCategory(id, actorStaffId);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export catalog categories using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllCategoriesDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.categoryService.export(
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
