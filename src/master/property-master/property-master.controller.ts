import {
  CreatePropertyMasterDto,
  ExportRequestDto,
  FindAllPropertyMastersDto,
  StatusEnum,
  UpdatePropertyMasterDto,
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
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { PropertyMasterService } from './property-master.service';

@ApiTags('Catalog property master')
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
    name: 'status',
    required: false,
    example: StatusEnum.ACTIVE,
  })
  @ApiResponse({
    status: 200,
    description: 'Property masters retrieved successfully',
  })
  async findAllPropertyMasters(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
  ) {
    return await this.propertyMasterService.findAllPropertyMasters({
      search,
      page,
      limit,
      status,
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

  @Post('export')
  @ApiOperation({
    summary: 'Export property masters using same filters as list API',
  })
  async export(
    @Query() query: FindAllPropertyMastersDto,
    @Body() body: ExportRequestDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const payload = await this.propertyMasterService.export(query, body);

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }
}
