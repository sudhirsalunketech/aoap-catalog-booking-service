import {
  CreateBundleItemsMasterDto,
  ExportRequestDto,
  FindAllBundleItemsMasterDto,
  StatusEnum,
  UpdateBundleItemsMasterDto,
} from '@aoap/aoap-data-layer';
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
import { BundleItemsMasterService } from './bundle-items-master.service';

@ApiTags('Catalog bundle items master')
@Controller('master/catalog/bundle-items-masters')
export class BundleItemsMasterController {
  constructor(
    private readonly bundleItemsMasterService: BundleItemsMasterService,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new bundle item master' })
  async createBundleItemsMaster(@Body() dto: CreateBundleItemsMasterDto) {
    return await this.bundleItemsMasterService.createBundleItemsMaster(dto);
  }

  @Put(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Update bundle item master by ID' })
  async updateBundleItemsMaster(
    @Param('id') id: string,
    @Body() dto: UpdateBundleItemsMasterDto,
  ) {
    return await this.bundleItemsMasterService.updateBundleItemsMaster(id, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all bundle items master with search & pagination',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'status', required: false })
  async findAllBundleItemsMaster(
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status: StatusEnum = StatusEnum.ACTIVE,
  ) {
    return await this.bundleItemsMasterService.findAllBundleItemsMaster({
      search,
      page,
      limit,
      status,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get bundle item master by ID' })
  async findBundleItemsMasterById(@Param('id') id: string) {
    return await this.bundleItemsMasterService.findBundleItemsMasterById(id);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Soft delete bundle item master by ID' })
  async deleteBundleItemMaster(@Param('id') id: string) {
    return await this.bundleItemsMasterService.deleteBundleItemMaster(id);
  }

  @Post('/upload/images')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('images'))
  async uploadImages(@UploadedFiles() files: Express.Multer.File[]) {
    return await this.bundleItemsMasterService.uploadImages(files);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export bundle items masters using same filters as list API',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindAllBundleItemsMasterDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.bundleItemsMasterService.export(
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
