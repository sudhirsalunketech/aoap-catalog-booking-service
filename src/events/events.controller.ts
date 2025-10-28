import {
  EventsRepo,
  S3Service,
  CreateEventMasterDto,
  CreateEventTypeDto,
  UpdateEventMasterDto,
  UpdateEventTypeDto,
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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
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
import { v4 as uuidv4 } from 'uuid';

@ApiTags('Events')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth('JWT-auth')
@Controller('events')
export class EventsController {
  constructor(
    private readonly eventService: EventsRepo,
    private readonly s3Service: S3Service,
  ) {}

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
    const result = await this.eventService.createType(dto);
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
    const result = await this.eventService.findAllTypes();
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
    const result = await this.eventService.findTypeById(id);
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
    const result = await this.eventService.updateType(id, dto);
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
    await this.eventService.deleteType(id);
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
    // Auto-generate event code
    const eventCode = this.generateEventCode(dto.title);
    dto.eventCode = eventCode;

    const uploadedUrls: string[] = [];

    for (const file of files) {
      const fileData = file.originalname?.split('.');
      const fileExtension = fileData[fileData.length - 1];

      const uniqueKey = `public/events/${uuidv4()}.${fileExtension}`;
      const response = await this.s3Service.putObject(uniqueKey, file.buffer);
      const fileUrl = response.url;
      uploadedUrls.push(fileUrl);
    }

    dto.images = uploadedUrls;

    const result = await this.eventService.createEvent(dto);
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
  @ApiResponse({
    status: 200,
    description: 'Events retrieved successfully',
  })
  async getEvents(
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    const result = await this.eventService.findAllEvents(search, +page, +limit);
    return {
      success: true,
      message: 'Events retrieved successfully',
      ...result,
    };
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
    const result = await this.eventService.findEventById(id);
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
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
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
        await this.s3Service.deleteObject(key);
      }
    }

    dto.images = mergedImages;

    const result = await this.eventService.updateEvent(id, dto);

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
    await this.eventService.deleteEvent(id);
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
    await this.eventService.publishEvent(id, body.publish);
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
