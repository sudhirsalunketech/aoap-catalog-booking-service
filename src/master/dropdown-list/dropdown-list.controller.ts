import {
  GetMasterDropdownDto,
  PublishStatusEnum,
  StatusEnum,
} from '@aoap/aoap-data-layer';
import { Controller, Get, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AuthenticatedStaffRequest,
  resolveStaffIdFromRequest,
} from '../../common/auth-request.util';
import { DropdownListService } from './dropdown-list.service';

@ApiTags('Master dropdown list')
@Controller('master/dropdown-list')
export class DropdownListController {
  constructor(private readonly dropdownListService: DropdownListService) {}

  @Get()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get dynamic master dropdown list by table name',
    description:
      'Returns id and name by default. Pass columns to return only those fields. Requires staff/admin Bearer JWT.',
  })
  @ApiQuery({
    name: 'tableName',
    required: true,
    example: 'category',
    description:
      'Table name (e.g. category, property_master, catalog.category)',
  })
  @ApiQuery({
    name: 'schema',
    required: false,
    example: 'catalog',
    description: 'Optional schema when tableName is not schema-qualified',
  })
  @ApiQuery({
    name: 'columns',
    required: false,
    example: 'code,name',
    description:
      'Comma-separated columns. When omitted, returns id and name only.',
  })
  @ApiQuery({ name: 'search', required: false, description: 'Search keyword' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
    schema: { default: StatusEnum.ACTIVE },
    description:
      'Filter by active status. Default: active (returns active records only).',
  })
  @ApiQuery({
    name: 'publish',
    required: false,
    enum: PublishStatusEnum,
    example: PublishStatusEnum.PUBLISHED,
    description:
      'Filter by publish status (published / unpublished / all). Only applies to tables with is_published. Omit to skip publish filter.',
  })
  @ApiQuery({
    name: 'filterColumn',
    required: false,
    isArray: true,
    example: ['property_id'],
    description:
      'Column name(s) for exact-match filter. Must be used with filterValue. Examples: property_id with values 1,2 (same column); property_id,category_id with 1,5 (paired AND filters).',
  })
  @ApiQuery({
    name: 'filterValue',
    required: false,
    isArray: true,
    example: ['1', '2'],
    description:
      'Value(s) matched to filterColumn by position. Same column + multiple values: filterColumn=property_id&filterValue=1,2. Multiple columns: filterColumn=property_id,category_id&filterValue=1,5. Repeat params also supported.',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiResponse({
    status: 200,
    description: 'Dropdown list retrieved successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  @ApiResponse({
    status: 404,
    description: 'Table not found or does not exist',
  })
  async getDropdownList(
    @Req() req: AuthenticatedStaffRequest,
    @Query() dto: GetMasterDropdownDto,
  ) {
    resolveStaffIdFromRequest(req);
    return this.dropdownListService.getDropdownList(dto);
  }
}
