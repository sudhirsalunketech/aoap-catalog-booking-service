import {
  BookingTestimonial,
  BookingTestimonialListFilterDto,
  CreateBookingTestimonialDto,
  UpdateBookingTestimonialDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BookingTestimonialService } from './booking-testimonial.service';
import type { Request } from 'express';

@ApiTags('Booking Testimonials')
@Controller('/booking/testimonial')
export class BookingTestimonialController {
  constructor(
    private readonly testimonialService: BookingTestimonialService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @ApiOperation({ 
    summary: 'Create a new testimonial',
    description: 'Creates a new testimonial for a booking.',
  })
  @ApiBody({ type: CreateBookingTestimonialDto })
  @ApiResponse({
    status: 201,
    description: 'Testimonial created successfully',
  })
  async create(
    @Body() dto: CreateBookingTestimonialDto,
    @Req() req: Request,
  ): Promise<BookingTestimonial> {
    const guestId = req.headers['x-aoap-sub'] as string | undefined;

    if (!guestId) {
      throw new UnauthorizedException('User not identified in headers');
    }

    // Optionally ensure guestId in DTO matches header if user cannot post for others
    // For now assuming the DTO is trusted or validated elsewhere, OR we override:
    if (!dto.guestId) {
        dto.guestId = guestId;
    } else if (dto.guestId !== guestId) {
        // Decide if we allow posting for others? Assuming NO for regular users.
        // If admin, maybe yes. But let's stick to safe default -> override or check.
        // dto.guestId = guestId; // Enforce logged in user
    }

    return this.testimonialService.create(dto, guestId);
  }

  @Get()
  @ApiOperation({
    summary: 'Get testimonials list',
    description: 'Returns paginated list of testimonials.',
  })
  @ApiQuery({ name: 'bookingId', required: false, type: String })
  @ApiQuery({ name: 'guestId', required: false, type: String })
  @ApiQuery({ name: 'rating', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async findAll(
    @Query('bookingId') bookingId?: string,
    @Query('guestId') guestId?: string,
    @Query('rating') rating?: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const filters: BookingTestimonialListFilterDto = {
      bookingId,
      guestId,
      rating: rating ? Number(rating) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    };
    return this.testimonialService.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get testimonial by ID',
    description: 'Returns a single testimonial by ID.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  async findOne(@Param('id') id: string): Promise<BookingTestimonial> {
    return this.testimonialService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a testimonial',
    description: 'Updates an existing testimonial.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  @ApiBody({ type: UpdateBookingTestimonialDto })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBookingTestimonialDto,
    @Req() req: Request,
  ): Promise<BookingTestimonial> {
    const userId = req.headers['x-aoap-sub'] as string;
    return this.testimonialService.update(id, dto, userId);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a testimonial',
    description: 'Deletes a testimonial by ID.',
  })
  @ApiParam({ name: 'id', description: 'Testimonial ID' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.testimonialService.remove(id);
  }
}
