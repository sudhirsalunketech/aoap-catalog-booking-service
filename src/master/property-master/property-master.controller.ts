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
  UseInterceptors,
} from '@nestjs/common';
import {
  CreatePropertyMasterDto,
  UpdatePropertyMasterDto,
} from '@aoap/aoap-data-layer';
import { PropertyMasterService } from './property-master.service';
import {
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';

@ApiTags('Catalog property master')
@Controller('master/catalog/property-masters')
export class PropertyMasterController {
  constructor(private propertyMasterService: PropertyMasterService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new property master' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({
    status: 201,
    description: 'Property master created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @UseInterceptors(FilesInterceptor('images'))
  async createPropertyMaster(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: CreatePropertyMasterDto,
  ) {
    return await this.propertyMasterService.createPropertyMaster(files, dto);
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
  @ApiResponse({
    status: 200,
    description: 'Property masters retrieved successfully',
  })
  async findAllPropertyMasters(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return await this.propertyMasterService.findAllPropertyMasters({
      search,
      page,
      limit,
    });
  }

  @Put(':id')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async updatePropertyMasterById(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: UpdatePropertyMasterDto,
  ) {
    return await this.propertyMasterService.updatePropertyMaster(
      id,
      files,
      dto,
    );
  }

  @Delete(':id')
  async deletePropertyMasterById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyMasterService.deletePropertyMaster(id);
  }
}
