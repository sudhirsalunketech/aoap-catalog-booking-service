import {
  CreateProductDto,
  DeleteProductAmenityDto,
  ProductCatalogMaster,
  S3Service,
} from '@aoap/aoap-data-layer';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { validate } from 'class-validator';
import { MasterService } from './master.service';

@ApiTags('Master')
@Controller('/master')
export class MasterController {
  private maxImages: number;
  constructor(
    private readonly masterService: MasterService,
    private readonly s3Service: S3Service,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Get all active categories' })
  async getCategoriesDropdown() {
    return await this.masterService.getActiveCategories();
  }

  @Get('subCategories')
  @ApiOperation({
    summary: 'Get active subcategories (optionally filtered by category code)',
  })
  @ApiQuery({
    name: 'categoryCode',
    required: false,
    type: String,
    description: 'Optional parent category code (e.g., "STAY", "RENTAL")',
  })
  async getSubCategoriesDropdown(@Query('categoryCode') categoryCode?: string) {
    return await this.masterService.getSubCategories(categoryCode);
  }

  @Get('amenities')
  @ApiOperation({
    summary:
      'Get all active property amenities  (optionally filtered by amenities type)',
  })
  @ApiQuery({
    name: 'type',
    required: false,
    type: String,
    description: 'Filter amenities by type (e.g., FREE, PAID, OPTIONAL)',
  })
  async getActiveAmenities(@Query('type') type?: string) {
    return await this.masterService.getActiveAmenities(type);
  }

  @Get('amenities/:id')
  @ApiOperation({ summary: 'Get property amenity details by ID' })
  async getAmenityById(@Param('id') id: number) {
    return await this.masterService.getAmenityById(id);
  }

  @Get('property')
  @ApiOperation({
    summary: 'Get all active properties',
    description:
      'Fetches all active properties from catalog.property_master table (is_active = true).',
  })
  async getAllActiveProperties() {
    return await this.masterService.getAllActiveProperties();
  }

  // ✅ 2. Get property details by ID
  @Get(':propertyId')
  @ApiOperation({
    summary: 'Get property details by ID',
    description:
      'Fetches a single property with all its details using propertyId.',
  })
  @ApiParam({
    name: 'propertyId',
    required: true,
    type: Number,
    description: 'Property ID to fetch details for',
  })
  async getPropertyDetails(@Param('propertyId') propertyId: number) {
    return await this.masterService.getPropertyDetails(propertyId);
  }
}
