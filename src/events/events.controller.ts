import { attachExportStaffId } from '../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../common/auth-request.util';
import {
  CreateEventMasterDto,
  CreateEventTypeDto,
  EventsRepo,
  ExportRequestDto,
  S3Service,
  UpdateEventMasterDto,
  UpdateEventTypeDto,
  WinstonLogger,
  FindEventMasterDto,
  StatusEnum,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { EventsService } from './events.service';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(
    private readonly eventService: EventsRepo,
    private readonly eventsExportService: EventsService,
    private readonly s3Service: S3Service,
    private readonly logger: WinstonLogger,
  ) {}

  private readonly context = EventsController.name;

  // ---------- EventType endpoints ----------
  @Post('types')
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new event type' })
  @ApiResponse({
    status: 201,
    description: 'Event type created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  async createType(@Body() dto: CreateEventTypeDto) {
    this.logger.log('Attempting to create event type...', this.context, dto);
    const result = await this.eventService.createType(dto);
    this.logger.log('Event type created successfully', this.context, dto);

    return {
      success: true,
      message: 'Event type created successfully',
      data: result,
    };
  }

  @Get('types')
  @ApiOperation({ summary: 'Get all event types' })
  @ApiResponse({
    status: 200,
    description: 'List of all event types retrieved successfully',
  })
  async findAllTypes() {
    this.logger.log('Attempting to find all event types...', this.context);
    const result = await this.eventService.findAllTypes();
    this.logger.log('Found all event types successfully', this.context, result);

    return {
      success: true,
      message: 'Event types retrieved successfully',
      data: result,
    };
  }

  @Get('types/:id')
  @ApiOperation({ summary: 'Get event type by ID' })
  @ApiParam({ name: 'id', type: Number, description: 'Event type ID' })
  @ApiResponse({
    status: 200,
    description: 'Event type data retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Event type not found' })
  async findTypeById(@Param('id', ParseIntPipe) id: number) {
    this.logger.log('Attempting to find event type by id...', this.context, {
      id,
    });
    const result = await this.eventService.findTypeById(id);
    this.logger.log(
      'Found event type by id successfully',
      this.context,
      result,
    );

    return {
      success: true,
      message: 'Event type data retrieved successfully',
      data: result,
    };
  }

  @Put('types/:id')
  @ApiOperation({ summary: 'Update an existing event type' })
  @ApiParam({ name: 'id', type: Number, description: 'Event type ID' })
  @ApiResponse({
    status: 200,
    description: 'Event type updated successfully',
  })
  @ApiResponse({ status: 404, description: 'Event type not found' })
  async updateType(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEventTypeDto,
  ) {
    this.logger.log('Attempting to update event type by id...', this.context, {
      id,
    });
    const result = await this.eventService.updateType(id, dto);
    this.logger.log('Updated event type by id successfully', this.context, {
      id,
    });

    return {
      success: true,
      message: 'Event type updated successfully',
      data: result,
    };
  }

  @Delete('types/:id')
  @ApiOperation({ summary: 'Delete an event type' })
  @ApiParam({ name: 'id', type: Number, description: 'Event type ID' })
  @ApiResponse({
    status: 200,
    description: 'Event type deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Event type not found' })
  async deleteType(@Param('id', ParseIntPipe) id: number) {
    this.logger.log('Attempting to delete event type by id...', this.context, {
      id,
    });
    await this.eventService.deleteType(id);
    this.logger.log('Deleted event type by id  successfully', this.context, {
      id,
    });

    return {
      success: true,
      message: 'Event type deleted successfully',
    };
  }

  // ---------- EventMaster endpoints ----------
  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a new event' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({
    status: 201,
    description: 'Event created successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid event data' })
  @UseInterceptors(FilesInterceptor('images'))
  async createEvent(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: CreateEventMasterDto,
  ) {
    this.logger.log('Attempting to create event...', this.context, dto);

    // Auto-generate event code
    const eventCode = this.generateEventCode(dto.title);
    dto.eventCode = eventCode;

    const uploadedUrls: string[] = [];

    for (const file of files) {
      const fileData = file.originalname?.split('.');
      const fileExtension = fileData[fileData.length - 1];

      const uniqueKey = `public/events/${uuidv4()}.${fileExtension}`;

      this.logger.log('Attempting to upload the image file...', this.context, {
        file: uniqueKey,
      });
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      const fileUrl = response.url;
      this.logger.log('Uploaded the image file successfully', this.context, {
        file: fileUrl,
      });

      uploadedUrls.push(fileUrl);
    }

    dto.images = uploadedUrls;

    const result = await this.eventService.createEvent(dto);
    this.logger.log('Created event successfully', this.context, result);

    return {
      success: true,
      message: 'Event created successfully',
      data: result,
    };
  }

  @Get()
  @ApiOperation({ summary: 'Get all events with optional search & pagination' })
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
    description: 'Filter by status',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    example: 'event',
    description: 'Search term for event name, code, or description',
  })
  @ApiResponse({
    status: 200,
    description: 'Events retrieved successfully',
  })
  async getEvents(@Query() dto: FindEventMasterDto) {
    this.logger.log('Attempting to find all events...', this.context);
    const result = await this.eventService.findAllEvents(dto);
    this.logger.log('Found all events successfully', this.context, result);

    return {
      success: true,
      message: 'Events retrieved successfully',
      ...result,
    };
  }

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export events',
    description:
      'Export filtered events as CSV or PDF. Requires Bearer token. Use same query params as GET list for filters.',
  })
  @ApiResponse({ status: 200, description: 'File download (CSV or PDF)' })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FindEventMasterDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.eventsExportService.export(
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
  @ApiOperation({ summary: 'Get event by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Event ID' })
  @ApiResponse({
    status: 200,
    description: 'Event data fetched successfully',
  })
  @ApiResponse({ status: 404, description: 'Event not found' })
  async getEventById(@Param('id') id: string) {
    this.logger.log('Attempting to find event by id...', this.context, { id });
    const result = await this.eventService.findEventById(id);
    this.logger.log(
      'Found event by id successfully',
      this.context,
      result ? result : {},
    );

    return {
      success: true,
      message: 'Event data fetched successfully',
      data: result,
    };
  }

  @Put(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Update an existing event' })
  @ApiParam({ name: 'id', type: String, description: 'Event ID' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({
    status: 200,
    description: 'Event updated successfully',
  })
  @ApiResponse({ status: 404, description: 'Event not found' })
  @UseInterceptors(FilesInterceptor('images'))
  async updateEvent(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: UpdateEventMasterDto,
  ) {
    this.logger.log('Attempting to update event by id...', this.context, {
      id,
    });
    // If title is updated, regenerate event code
    if (dto.title) {
      dto.eventCode = this.generateEventCode(dto.title);
    }

    // Handle new image uploads
    const uploadedUrls: string[] = [];

    if (files && files.length > 0) {
      for (const file of files) {
        // Handle S3 upload
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/events/${uuidv4()}.${fileExtension}`;

        this.logger.log('Attempting to upload image file...', this.context, {
          file: uniqueKey,
        });
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded image file successfully', this.context, {
          file: fileUrl,
        });
        uploadedUrls.push(fileUrl);
      }
    }

    let mergedImages: string[] = [];

    // add the images with the existing ones
    if (dto.existingImages) {
      try {
        const existing = Array.isArray(dto.existingImages)
          ? dto.existingImages
          : JSON.parse(dto.existingImages);
        mergedImages = [...existing, ...uploadedUrls];
      } catch {
        mergedImages = uploadedUrls;
      }
    } else {
      mergedImages = uploadedUrls;
    }

    // delete the deleted images from the bucket
    if (dto.deletedImages) {
      const deleted = Array.isArray(dto.deletedImages)
        ? dto.deletedImages
        : JSON.parse(dto.deletedImages);

      for (const imageUrl of deleted) {
        const key = imageUrl.split('.amazonaws.com/')[1];
        this.logger.log('Attempting to delete image file...', this.context, {
          file: key,
        });
        await this.s3Service.deleteObject(key);
        this.logger.log('Deleted image file successfully', this.context, {
          file: key,
        });
      }
    }

    dto.images = mergedImages;

    const result = await this.eventService.updateEvent(id, dto);
    this.logger.log('Updated event successfully', this.context, result);

    return {
      success: true,
      message: 'Event updated successfully',
      data: result,
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an event by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Event ID' })
  @ApiResponse({
    status: 200,
    description: 'Event deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Event not found' })
  async deleteEvent(@Param('id') id: string) {
    this.logger.log('Attempting to delete event by id...', this.context, {
      id,
    });
    await this.eventService.deleteEvent(id);
    this.logger.log('Deleted event by id successfully', this.context, { id });
    return {
      success: true,
      message: 'Event deleted successfully',
    };
  }

  @Put(':id/publish')
  async publishEvent(
    @Param('id') id: string,
    @Body() body: { publish: number },
  ) {
    this.logger.log('Attempting to publish event by id...', this.context, {
      id,
    });
    await this.eventService.publishEvent(id, body.publish);
    this.logger.log(
      `Event ${body.publish ? 'published' : 'unpublished'} successfully`,
      this.context,
      { id },
    );
    return {
      success: true,
      message: `Event ${body.publish ? 'published' : 'unpublished'} successfully`,
    };
  }

  // ---------- Utility: event code generator ----------
  private generateEventCode(title: string): string {
    const baseCode = title
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/[^A-Z0-9_]/g, '');

    const timestamp = Date.now().toString().slice(-5);
    return `EVT_${baseCode}_${timestamp}`;
  }
}
