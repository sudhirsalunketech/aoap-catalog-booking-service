import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CreateActivityStaffMappingDto,
  FindActivityStaffMappingDto,
  UpdateActivityStaffMappingDto,
} from '@aoap/aoap-data-layer';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ActivityStaffMappingService } from './activity-staff-mapping.service';
import type { Request } from 'express';
import { ActivityStaffMappingStatusFilter } from '@aoap/aoap-data-layer';

type AuthenticatedRequest = Request & {
  user?: {
    sub?: string | number;
    userId?: string | number;
    staffId?: string | number;
    staff_id?: string | number;
  };
};

@ApiTags('Activity Staff Mapping')
@ApiBearerAuth('JWT-auth')
@Controller('master/activity-staff-mapping')
export class ActivityStaffMappingController {
  constructor(
    private readonly activityStaffMappingService: ActivityStaffMappingService,
  ) {}

  @Get('activity-ids')
  async findStaffMappedActivityIds(
    @Req() req: AuthenticatedRequest,
    @Query() dto: FindActivityStaffMappingDto,
  ) {
    const actorStaffId = this.resolveActorStaffId(req);
    if (!actorStaffId) {
      throw new UnauthorizedException(
        'Authenticated staff id is required to view activity staff mappings.',
      );
    }
    if (!dto.staffId) {
      dto.staffId = actorStaffId;
    }
    return this.activityStaffMappingService.findStaffMappedActivityIds(dto);
  }

  @Get('')
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ActivityStaffMappingStatusFilter,
    description: 'Filter by status',
    example: ActivityStaffMappingStatusFilter.ACTIVE,
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of items per page',
    example: 10,
  })
  @ApiQuery({
    name: 'activityTypeId',
    required: false,
    type: String,
    description: 'Filter by activity type id',
    example: '55',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description:
      'Search by staff name, email, mobile, activity name, staffId, or activityId',
    example: 'john',
  })
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() dto: FindActivityStaffMappingDto,
  ) {
    const actorStaffId = this.resolveActorStaffId(req);
    if (!actorStaffId) {
      throw new UnauthorizedException(
        'Authenticated staff id is required to view activity staff mappings.',
      );
    }
    if (!dto.staffId) {
      dto.staffId = actorStaffId;
    }
    return this.activityStaffMappingService.findAll(dto);
  }

  @Post('')
  @ApiOperation({
    summary: 'Create or update activity-staff mappings by staffId',
    description:
      'Single endpoint for create/update by staffId. Pass `staffId` with `activityIds`; system will sync mappings for that staff (add missing mappings and remove unselected ones).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['staffId', 'activityIds'],
      properties: {
        staffId: { type: 'string', example: '10' },
        activityIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          example: ['101', '102', '103'],
        },
      },
      examples: [
        {
          id: 'syncByStaffExample',
          summary: 'Sync mappings by staffId',
          value: {
            staffId: '10',
            activityIds: ['101', '102', '103'],
          },
        },
      ],
    },
  })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body()
    dto: CreateActivityStaffMappingDto & { activityIds?: string[] },
  ) {
    const actorStaffId = this.resolveActorStaffId(req);
    if (!actorStaffId) {
      throw new UnauthorizedException(
        'Authenticated user is required to create activity staff mapping.',
      );
    }

    if (dto.activityIds && dto.activityIds.length > 0) {
      return this.activityStaffMappingService.syncByStaffId(
        dto.staffId,
        dto.activityIds,
        actorStaffId,
      );
    }

    return this.activityStaffMappingService.create(dto, actorStaffId);
  }

  @Put(':id')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        staffId: { type: 'string', example: '10' },
        activityIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          example: ['101', '102'],
        },
      },
    },
  })
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateActivityStaffMappingDto & { activityIds?: string[] },
  ) {
    const actorStaffId = this.resolveActorStaffId(req);
    if (!actorStaffId) {
      throw new UnauthorizedException(
        'Authenticated staff id is required to set updatedBy',
      );
    }
    return this.activityStaffMappingService.update(id, dto, actorStaffId);
  }

  @Post('test-mail')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['staffId', 'activityIds'],
      properties: {
        staffId: { type: 'string', example: '10' },
        activityIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          example: ['101', '102', '103'],
        },
        action: {
          type: 'string',
          enum: ['created', 'updated'],
          example: 'updated',
        },
      },
    },
  })
  async testMail(
    @Body()
    body: {
      staffId: string;
      activityIds?: string[];
      action?: 'created' | 'updated';
    },
  ) {
    return this.activityStaffMappingService.sendTestMail(
      body.staffId,
      body.activityIds,
      body.action ?? 'updated',
      'system',
    );
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.activityStaffMappingService.remove(id);
  }

  private resolveActorStaffId(req: AuthenticatedRequest): string | null {
    const user = req?.user;
    const rawStaffHeader =
      req.headers['x-aoap-sub'] ??
      req.headers['x-staff-id'] ??
      req.headers['x-staffid'] ??
      req.headers['x-aoap-staff-id'] ??
      req.headers['x-aoap-staffid'];
    const staffIdFromHeader = Array.isArray(rawStaffHeader)
      ? rawStaffHeader[0]
      : rawStaffHeader;

    let rawId: string | number | undefined =
      user?.staffId ??
      user?.staff_id ??
      user?.sub ??
      user?.userId ??
      staffIdFromHeader?.toString();

    if (!rawId) {
      const authHeader = req.headers['authorization'];
      const bearerToken =
        (Array.isArray(authHeader) ? authHeader[0] : authHeader) ?? '';
      if (bearerToken.startsWith('Bearer ')) {
        const token = bearerToken.slice(7);
        try {
          const payloadPart = token.split('.')[1];
          if (payloadPart) {
            const decodedPayload = Buffer.from(payloadPart, 'base64').toString(
              'utf-8',
            );
            const payload = JSON.parse(decodedPayload) as {
              sub?: string | number;
              userId?: string | number;
              staffId?: string | number;
              staff_id?: string | number;
            };
            rawId =
              payload.staffId ??
              payload.staff_id ??
              payload.sub ??
              payload.userId;
          }
        } catch {
          return null;
        }
      }
    }

    if (rawId === undefined || rawId === null) return null;
    const normalized = rawId.toString().trim();
    return normalized || null;
  }
}
