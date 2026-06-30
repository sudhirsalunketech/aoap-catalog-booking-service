import {
  CreatePropertyAmenityDto,
  ExportRequestDto,
  FindAllPropertyAmenitiesDto,
  StatusEnum,
  UpdatePropertyAmenityDto,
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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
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
import { PropertyAmenitiesService } from './property-amenities.service';

@ApiTags('Catalog master property amenities')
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
    name: 'status',
    required: false,
    example: StatusEnum.ACTIVE,
  })
  @ApiResponse({
    status: 200,
    description: 'Property amenities retrieved successfully',
  })
  async findAllPropertyAmenities(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
  ) {
    return await this.propertyAmenitiesService.findAllPropertyAmenities({
      search,
      page,
      limit,
      status,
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

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export property amenities using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllPropertyAmenitiesDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.propertyAmenitiesService.export(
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
