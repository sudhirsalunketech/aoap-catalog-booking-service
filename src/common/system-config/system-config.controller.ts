import {
  CreateSystemConfigDto,
  FindSystemConfigDto,
  StatusEnum,
  SystemConfig,
  SystemConfigFindByIdReponseDto,
  SystemConfigUpdateReponseDto,
  UpdateSystemConfigDto,
  WinstonLogger,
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
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SystemConfigService } from './system-config.service';

@ApiTags('System Configuration')
@Controller('master/system-config')
export class SystemConfigController {
  constructor(
    private readonly systemConfigService: SystemConfigService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new system configuration' })
  @ApiResponse({
    status: 201,
    description: 'System configuration created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 409, description: 'Configuration key already exists' })
  async create(@Body() dto: CreateSystemConfigDto) {
    return await this.systemConfigService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all system configurations with optional filtering',
  })
  @ApiQuery({
    name: 'portalScope',
    required: false,
    enum: ['admin', 'web', 'both'],
    description: 'Filter by portal scope',
  })
  @ApiQuery({
    name: 'isFeatureToggle',
    required: false,
    type: Boolean,
    description: 'Filter by feature toggle flag',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Search in config key and display name',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: StatusEnum,
    description: 'Filter by status (active/inactive/all)',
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
    name: 'includeDetails',
    required: false,
    type: Boolean,
    example: false,
    description:
      'Include full configuration details (true) or return only key-value pairs (false). Default: false',
  })
  @ApiResponse({
    status: 200,
    description: 'System configurations retrieved successfully',
  })
  async findAll(@Query() dto: FindSystemConfigDto) {
    return await this.systemConfigService.findAll(dto);
  }

  @Get('key/:key')
  @ApiOperation({
    summary: 'Get system configuration by config key',
  })
  @ApiResponse({
    status: 200,
    description: 'System configuration retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  async findByKey(@Param('key') key: string) {
    return await this.systemConfigService.findByKey(key);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get system configuration by id' })
  @ApiResponse({
    status: 200,
    type: SystemConfigFindByIdReponseDto,
    description: 'System configuration retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  async findById(@Param('id') id: string) {
    return await this.systemConfigService.findById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update system configuration' })
  @ApiResponse({
    status: 200,
    description: 'System configuration updated successfully',
    type: SystemConfigUpdateReponseDto,
  })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  @ApiResponse({ status: 409, description: 'Configuration key already exists' })
  async update(@Param('id') id: string, @Body() dto: UpdateSystemConfigDto) {
    return await this.systemConfigService.update(id, dto);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Activate system configuration' })
  @ApiResponse({
    status: 200,
    description: 'System configuration activated successfully',
  })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  async activate(@Param('id') id: string) {
    return await this.systemConfigService.activate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete (soft delete) system configuration' })
  @ApiResponse({
    status: 200,
    description: 'System configuration deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  async delete(@Param('id') id: string) {
    return await this.systemConfigService.delete(id);
  }
}
