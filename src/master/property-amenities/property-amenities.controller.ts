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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PropertyAmenitiesService } from './property-amenities.service';
import {
  CreatePropertyAmenityDto,
  UpdatePropertyAmenityDto,
} from '@aoap/aoap-data-layer';
import { FilesInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';

@ApiTags('Catalog master property amenities')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth('JWT-auth')
@Controller('master/catalog/property-amenities')
export class PropertyAmenitiesController {
  constructor(private propertyAmenitiesService: PropertyAmenitiesService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new property amenity' })
  @ApiResponse({
    status: 201,
    description: 'Property amenity created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createPropertyAmenity(@Body() dto: CreatePropertyAmenityDto) {
    return await this.propertyAmenitiesService.createPropertyAmenity(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all property amenity with optional search & pagination',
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
    example: 10,
    description: 'To get the inactive data or not',
  })
  @ApiResponse({
    status: 200,
    description: 'Property amenities retrieved successfully',
  })
  async findAllPropertyAmenities(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('inactive') inactive?: boolean,
  ) {
    return await this.propertyAmenitiesService.findAllPropertyAmenities({
      search,
      page,
      limit,
      inactive,
    });
  }

  @Get(':id')
  async findPropertyAmenityById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyAmenitiesService.findPropertyAmenityById(id);
  }

  @Put(':id')
  async updatePropertyAmenityById(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyAmenityDto,
  ) {
    return await this.propertyAmenitiesService.updatePropertyAmenity(id, dto);
  }

  @Delete(':id')
  async deletePropertyAmenityById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyAmenitiesService.deletePropertyAmenity(id);
  }

  @Post('/upload/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async uploadImages(@UploadedFiles() files: Express.Multer.File[]) {
    return await this.propertyAmenitiesService.uploadImages(files);
  }
}
