import {
  CreateCatalogSubCategoryDto,
  ExportRequestDto,
  StatusEnum,
  BooleanFilterEnum,
  FindAllSubCategoriesDto,
  UpdateCatalogSubCategoryDto,
  WinstonLogger,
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
import { SubCategoryService } from './sub-category.service';

@ApiTags('Catalog master sub category')
@Controller('master/catalog/sub-categories')
export class SubCategoryController {
  private readonly context = SubCategoryController.name;

  constructor(
    private subCategoryService: SubCategoryService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a new catalog sub category',
    description:
      'Requires propertyId and categoryId. Validates category belongs to the property. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 201,
    description: 'Catalog sub category created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createSubCategory(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateCatalogSubCategoryDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.subCategoryService.createSubCategory(dto, actorStaffId);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all catalog sub category with optional search & pagination',
  })
  @ApiQuery({ name: 'search', required: false, description: 'Search keyword' })
  @ApiQuery({
    name: 'categoryCode',
    required: false,
    description:
      'Filter by parent category code(s). Comma-separated or repeated query params. Skipped when not passed, empty, or --.',
  })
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
      'Filter by parent category property ID(s). Comma-separated or repeated query params. Skipped when not passed, empty, or --.',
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
    description: 'Catalog sub categories retrieved successfully',
  })
  async findAllSubCategories(@Query() query: FindAllSubCategoriesDto) {
    this.logger.log(
      'GET /master/catalog/sub-categories received',
      this.context,
      {
        query,
      },
    );

    const startedAt = Date.now();
    const response = await this.subCategoryService.findAllSubCategories(query);

    this.logger.log(
      'GET /master/catalog/sub-categories completed',
      this.context,
      {
        durationMs: Date.now() - startedAt,
        total: response.pagination.total,
        returned: response.data.length,
        page: response.pagination.currentPage,
        limit: response.pagination.limit,
      },
    );

    return response;
  }

  @Get(':id')
  async findSubCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.subCategoryService.findSubCategoryById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update catalog sub category by ID',
    description:
      'Requires propertyId. Validates category belongs to the property. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog sub category updated successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateSubCategoryById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogSubCategoryDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.subCategoryService.updateSubCategory(
      id,
      dto,
      actorStaffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete catalog sub category by ID',
    description:
      'Soft deletes a sub category. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog sub category deleted successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deleteSubCategoryById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.subCategoryService.deleteSubCategory(id, actorStaffId);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export catalog sub categories using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllSubCategoriesDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.subCategoryService.export(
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
