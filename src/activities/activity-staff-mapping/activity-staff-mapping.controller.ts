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
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  CreateActivityStaffMappingDto,
  FindActivityStaffMappingDto,
  UpdateActivityStaffMappingDto,
} from '@aoap/aoap-data-layer';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { ActivityStaffMappingService } from './activity-staff-mapping.service';
import type { Request } from 'express';

type AuthenticatedRequest = Request & {
  user?: {
    sub?: string | number;
    userId?: string | number;
  };
};

@ApiTags('Activity Staff Mapping')
@Controller('master/activity-staff-mapping')
export class ActivityStaffMappingController {
  constructor(
    private readonly activityStaffMappingService: ActivityStaffMappingService,
  ) {}

  @Get('')
  async findAll(@Query() dto: FindActivityStaffMappingDto) {
    return this.activityStaffMappingService.findAll(dto);
  }

  @Post('')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  @ApiBody({
    schema: {
      type: 'object',
      required: ['staffId', 'activityId'],
      properties: {
        staffId: { type: 'string', example: '10' },
        activityId: { type: 'string', example: '101' },
      },
    },
  })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateActivityStaffMappingDto,
  ) {
    const actorStaffId = this.resolveActorStaffId(req);
    if (!actorStaffId) {
      throw new UnauthorizedException(
        'Authenticated user is required to create activity staff mapping.',
      );
    }
    return this.activityStaffMappingService.create(dto, actorStaffId);
  }

  @Put(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateActivityStaffMappingDto,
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
      required: ['staffId', 'activityId'],
      properties: {
        staffId: { type: 'string', example: '10' },
        activityId: { type: 'string', example: '101' },
        action: { type: 'string', enum: ['created', 'updated'], example: 'updated' },
      },
    },
  })
  async testMail(
    @Body()
    body: { staffId: string; activityId: string; action?: 'created' | 'updated' },
  ) {
    return this.activityStaffMappingService.sendTestMail(
      body.staffId,
      body.activityId,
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
    const rawId = user?.sub ?? user?.userId;
    if (rawId === undefined || rawId === null) return null;
    const normalized = rawId.toString().trim();
    return /^\d+$/.test(normalized) ? normalized : null;
  }
}
