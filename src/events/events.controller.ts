import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { EventsRepo } from '@aoap/aoap-data-layer';
import {
  CreateEventTypeDto,
  UpdateEventTypeDto,
  CreateEventMasterDto,
  UpdateEventMasterDto,
} from './dto';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventService: EventsRepo) {}

  // ---------- EventType endpoints ----------
  @Post('types')
  async createType(@Body() dto: CreateEventTypeDto) {
    const result = await this.eventService.createEventType(dto);
    return {
      success: true,
      message: 'Event type created successfully',
      data: result,
    };
  }

  @Get('types')
  async getTypes() {
    const result = await this.eventService.getEventTypes();
    return {
      success: true,
      message: 'Event types retrieved successfully',
      data: result,
    };
  }

  @Put('types/:id')
  async updateType(@Param('id') id: string, @Body() dto: UpdateEventTypeDto) {
    const result = await this.eventService.updateEventType(id, dto);
    return {
      success: true,
      message: 'Event type updated successfully',
      data: result,
    };
  }

  @Delete('types/:id')
  async deleteType(@Param('id') id: string) {
    const result = await this.eventService.deleteEventType(id);
    return {
      success: true,
      message: 'Event type deleted successfully',
      data: result,
    };
  }

  // ---------- EventMaster endpoints ----------
  @Post()
  async createEvent(@Body() dto: CreateEventMasterDto) {
    // Auto-generate event code
    const eventCode = this.generateEventCode(dto.name);
    dto.eventCode = eventCode;

    const result = await this.eventService.createEvent(dto);
    return {
      success: true,
      message: 'Event created successfully',
      data: result,
    };
  }

  @Get()
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  async getEvents(
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    const result = await this.eventService.getEvents(search, +page, +limit);
    return {
      success: true,
      message: 'Events retrieved successfully',
      ...result,
    };
  }

  @Get(':id')
  async getEventById(@Param('id') id: string) {
    const result = await this.eventService.getEventById(id);
    return {
      success: true,
      message: 'Event data fetched successfully',
      data: result,
    };
  }

  @Put(':id')
  async updateEvent(
    @Param('id') id: string,
    @Body() dto: UpdateEventMasterDto,
  ) {
    // If name is updated, regenerate event code
    if (dto.name) {
      dto.eventCode = this.generateEventCode(dto.name);
    }

    const result = await this.eventService.updateEvent(id, dto);
    return {
      success: true,
      message: 'Event updated successfully',
      data: result,
    };
  }

  @Delete(':id')
  async deleteEvent(@Param('id') id: string) {
    const result = await this.eventService.deleteEvent(id);
    return {
      success: true,
      message: 'Event deleted successfully',
      data: result,
    };
  }

  // ---------- Utility: event code generator ----------
  private generateEventCode(name: string): string {
    // Convert event name to uppercase, replace spaces with underscores
    const baseCode = name
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/[^A-Z0-9_]/g, '');

    // Add a short timestamp for uniqueness
    const timestamp = Date.now().toString().slice(-5);
    return `EVT_${baseCode}_${timestamp}`;
  }
}
