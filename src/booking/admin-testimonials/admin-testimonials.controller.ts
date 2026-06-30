import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminTestimonialsService } from './admin-testimonials.service';
import {
  BookingTestimonialListFilterDto,
  ExportRequestDto,
  UpdateTestimonialPublishDto,
} from '@aoap/aoap-data-layer';
import { type Response } from 'express';
import { attachExportStaffId } from '../../common/export-staff.util';
import { type AuthenticatedStaffRequest } from '../../common/auth-request.util';

@ApiTags('Admin booking testimonials')
@Controller('admin/bookings/testimonials')
export class AdminTestimonialsController {
  constructor(private readonly testimonialService: AdminTestimonialsService) {}

  @Get('')
  async findAllTestimonials(@Query() dto: BookingTestimonialListFilterDto) {
    return this.testimonialService.findAllTestimonials(dto);
  }

  @Post(':testimonialId/publish')
  async updateTestimonialIsPublish(
    @Param('testimonialId') testimonialId: string,
    @Body() dto: UpdateTestimonialPublishDto,
  ) {
    return this.testimonialService.updateTestimonialIsPublish(
      testimonialId,
      dto.isPublish,
    );
  }

  @Post('export')
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: BookingTestimonialListFilterDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    const payload = await this.testimonialService.export(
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
