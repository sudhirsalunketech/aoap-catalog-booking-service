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
import { PropertyMasterService } from './property-master.service';

@ApiTags('Catalog property master')
@Controller('master/catalog/property-masters')
export class PropertyMasterController {
  constructor(private propertyMasterService: PropertyMasterService) {}

  @Post()
  @HttpCode(201)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a new property master',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 201,
    description: 'Property master created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createPropertyMaster(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreatePropertyMasterDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.propertyMasterService.createPropertyMaster(
      dto,
      actorStaffId,
    );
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

  @Post('upload/images')
  @ApiBearerAuth('JWT-auth')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  @ApiOperation({
    summary: 'Upload property master images',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async uploadImages(
    @Req() req: AuthenticatedStaffRequest,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    resolveStaffIdFromRequest(req);
    return await this.propertyMasterService.uploadImages(files);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export property masters using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllPropertyMastersDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.propertyMasterService.export(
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

  @Get(':id')
  @ApiOperation({
    summary: 'Get property master by ID',
  })
  async findPropertyMasterById(@Param('id', ParseIntPipe) id: number) {
    return await this.propertyMasterService.findPropertyMasterById(id);
  }

  @Put(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update property master by ID',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updatePropertyMasterById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyMasterDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.propertyMasterService.updatePropertyMaster(
      id,
      dto,
      actorStaffId,
    );
  }

  @Delete(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete property master by ID',
    description:
      'Soft deletes a property master. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async deletePropertyMasterById(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return await this.propertyMasterService.deletePropertyMaster(
      id,
      actorStaffId,
    );
  }
}
