import { CalendarAvailabilityService } from '@/calendar-availability/calendar-availability.service';
import {
  ProductCalendarAvailabilityQueryDto,
  ProductCalendarAvailabilityResponseDto,
  PRODUCT_CALENDAR_AVAILABILITY_RESPONSE,
} from '@aoap/aoap-data-layer';
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Calendar Availability')
@Controller('calendar-availability')
export class CalendarAvailabilityController {
  constructor(
    private readonly calendarAvailabilityService: CalendarAvailabilityService,
  ) {}

  @Get('product')
  @ApiOperation({
    summary: 'Get unavailable calendar dates for a product',
    description:
      'Public endpoint for booking calendar grey-out on product detail and checkout flows.\n\n' +
      '**Inputs:** `productId` or `productCodeId`, `numberOfGuests`, and either `month` (YYYY-MM) or `startDate` + `endDate`.\n\n' +
      '**Frontend usage:** Pass `unavailableDates` to the DayPicker `disabled` prop. If the array is empty, only disable past dates locally.\n\n' +
      '**Separate from Pricing APIs:** Use `/api/pricing/bulk-product-pricing` or `/api/pricing/detailed-bulk-product-pricing` for stay pricing and range availability after the guest selects check-in/check-out.\n\n' +
      '**Separate from Cart APIs:** Use `/api/cart/:cartId/unit-availability` to re-validate items already in the cart.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Calendar availability for the product. `unavailableDates` lists check-in dates that should be disabled.',
    type: ProductCalendarAvailabilityResponseDto,
    schema: {
      example: PRODUCT_CALENDAR_AVAILABILITY_RESPONSE,
    },
  })
  @ApiBadRequestResponse({
    description:
      'Missing product id, invalid date range, or guest count exceeds configured limits',
  })
  @ApiNotFoundResponse({
    description: 'Active product not found',
  })
  async getProductCalendarAvailability(
    @Query() query: ProductCalendarAvailabilityQueryDto,
  ): Promise<ProductCalendarAvailabilityResponseDto> {
    return this.calendarAvailabilityService.getProductCalendarAvailability(
      query,
    );
  }
}
