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
  CreatePropertyMasterDto,
  UpdatePropertyMasterDto,
} from '@aoap/aoap-data-layer';
import { PropertyMasterService } from './property-master.service';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';

@ApiTags('Catalog property master')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth('JWT-auth')
@Controller('master/catalog/property-masters')
export class PropertyMasterController {
  constructor(private propertyMasterService: PropertyMasterService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new property master' })
  @ApiResponse({
    status: 201,
    description: 'Property master created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createPropertyMaster(@Body() dto: CreatePropertyMasterDto) {
    return await this.propertyMasterService.createPropertyMaster(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all property master with optional search & pagination',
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
    description: 'To get the data of inactive or not',
  })
  @ApiResponse({
    status: 200,
    description: 'Property masters retrieved successfully',
  })
  async findAllPropertyMasters(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('inactive') inactive?: boolean,
  ) {
    return await this.propertyMasterService.findAllPropertyMasters({
      search,
      page,
      limit,
      inactive,
    });
  }

  @Get(':id')
  async findPropertyMasterById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyMasterService.findPropertyMasterById(id);
  }

  @Put(':id')
  async updatePropertyMasterById(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyMasterDto,
  ) {
    return await this.propertyMasterService.updatePropertyMaster(id, dto);
  }

  @Delete(':id')
  async deletePropertyMasterById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyMasterService.deletePropertyMaster(id);
  }

  @Post('/upload/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async uploadImages(@UploadedFiles() files: Express.Multer.File[]) {
    return await this.propertyMasterService.uploadImages(files);
  }
}
