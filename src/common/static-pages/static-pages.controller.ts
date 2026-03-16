import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { StaticPagesService } from './static-pages.service';
import {
  CreateStaticPagesDto,
  FindStaticPagesDto,
  StatusEnum,
  UpdateStaticPagesDto,
} from '@aoap/aoap-data-layer';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';

@Controller('master/static-pages')
export class StaticPagesController {
  constructor(private readonly staticPagesService: StaticPagesService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new static page' })
  @ApiResponse({
    status: 201,
    description: 'Static page created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createStaticPages(@Body() dto: CreateStaticPagesDto) {
    return await this.staticPagesService.createStaticPages(dto);
  }

  @Get('/slug/:slug')
  @ApiOperation({
    summary: 'Get static page by slug',
  })
  async findStaticPagesBySlug(@Param('slug') slug: string) {
    return await this.staticPagesService.findStaticPagesBySlug(slug);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get static page by id' })
  async findStaticPagesById(@Param('id') id: string) {
    return await this.staticPagesService.findStaticPagesById(id);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all static pages with optional search & pagination',
  })
  @ApiQuery({
    name: 'slug',
    required: false,
    example: 'privacy-policy',
    description: 'Slug of the static page',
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
    description: 'Static pages retrieved successfully',
  })
  async findAllStaticPages(@Query() dto: FindStaticPagesDto) {
    return await this.staticPagesService.findAllStaticPages(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update static page' })
  @ApiResponse({
    status: 200,
    description: 'Static page updated successfully',
  })
  async updateStaticPages(
    @Param('id') id: string,
    @Body() dto: UpdateStaticPagesDto,
  ) {
    return await this.staticPagesService.updateStaticPages(id, dto);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Activate static page' })
  @ApiResponse({
    status: 200,
    description: 'Static page activated successfully',
  })
  async activateStaticPages(@Param('id') id: string) {
    return await this.staticPagesService.activateStaticPages(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete static page' })
  @ApiResponse({
    status: 200,
    description: 'Static page deleted successfully',
  })
  async deleteStaticPages(@Param('id') id: string) {
    return await this.staticPagesService.deleteStaticPages(id);
  }
}
