import {
  CreateBookingPricingLineDto,
  FindAllBookingPricingDto,
} from '@aoap/aoap-data-layer';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { AdminBookingPricingService } from './admin-booking-pricing.service';

@ApiTags('Admin Booking Pricings')
@Controller('admin/booking/pricings')
export class AdminBookingPricingController {
  constructor(
    private readonly adminBookingPricingService: AdminBookingPricingService,
  ) {}

  @Get('')
  async findAllBookingPricings(@Query() dto: FindAllBookingPricingDto) {
    return await this.adminBookingPricingService.findAllBookingPricings(dto);
  }

  @Post('')
  async createNewBookingPricing(@Body() dto: CreateBookingPricingLineDto) {
    return await this.adminBookingPricingService.createNewBookingPricing(dto);
  }
}
