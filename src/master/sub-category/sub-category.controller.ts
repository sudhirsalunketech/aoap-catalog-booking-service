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
import { SubCategoryService } from './sub-category.service';
import {
  CreateCatalogSubCategoryDto,
  UpdateCatalogSubCategoryDto,
} from '@aoap/aoap-data-layer';
import { AuthGuard } from '@nestjs/passport';

@ApiTags('Catalog master sub category')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth('JWT-auth')
@Controller('master/catalog/sub-categories')
export class SubCategoryController {
  constructor(private subCategoryService: SubCategoryService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new catalog sub category' })
  @ApiResponse({
    status: 201,
    description: 'Catalog sub category created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createSubCategory(@Body() dto: CreateCatalogSubCategoryDto) {
    return await this.subCategoryService.createSubCategory(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all catalog sub category with optional search & pagination',
  })
  @ApiQuery({ name: 'search', required: false, description: 'Search keyword' })
  @ApiQuery({
    name: 'categoryCode',
    required: false,
    description: 'Enter category code',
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
    name: 'inactive',
    required: false,
    example: 10,
    description: 'To get inactive records or not',
  })
  @ApiResponse({
    status: 200,
    description: 'Catalog sub categories retrieved successfully',
  })
  async findAllSubCategories(
    @Query('search') search?: string,
    @Query('categoryCode') categoryCode?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('inactive') inactive?: boolean,
  ) {
    return await this.subCategoryService.findAllSubCategories({
      search,
      categoryCode,
      page,
      limit,
      inactive,
    });
  }

  @Get(':id')
  async findSubCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.subCategoryService.findSubCategoryById(id);
  }

  @Put(':id')
  async updateSubCategoryById(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCatalogSubCategoryDto,
  ) {
    return await this.subCategoryService.updateSubCategory(id, dto);
  }

  @Delete(':id')
  async deleteSubCategoryById(@Param('id', ParseIntPipe) id: number) {
    return await this.subCategoryService.deleteSubCategory(id);
  }
}
