import { AdminBookingService } from '@/booking/admin-booking/admin-booking.service';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminDashboardService } from './admin-dashboard.service';
import { BookingBriefDetailsDto } from '@aoap/aoap-data-layer';

@ApiTags('Admin Dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(
    private readonly adminDashboardService: AdminDashboardService,
    private readonly adminBookingService: AdminBookingService,
  ) {}

  @Get('order-user-count')
  @ApiOperation({
    summary: 'Get total bookings and guests count for admin dashboard',
    description:
      'Returns aggregated counts for use on the admin dashboard: total active bookings and total active guests.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin dashboard order and user counts',
    schema: {
      type: 'object',
      properties: {
        totalGuests: {
          type: 'number',
          description: 'Total number of active guests',
          example: 1250,
        },
        totalBookings: {
          type: 'number',
          description: 'Total number of active bookings',
          example: 340,
        },
      },
    },
  })
  async getOrderUserCount() {
    return this.adminBookingService.getDashboardSummary();
  }

  @Get('')
  @ApiOperation({
    summary: 'Get admin dashboard',
    description: 'Returns admin dashboard data',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin dashboard data',
    type: Object,
  })
  async getAdminDashboard(@Query() dto: BookingBriefDetailsDto) {
    return await this.adminDashboardService.getAdminDashboard(dto);
  }

  @Get('reservations')
  @ApiOperation({
    summary: 'Get reservations details',
    description: 'Returns reservations details',
  })
  @ApiResponse({
    status: 200,
    description: 'Reservations details',
    type: Object,
  })
  async getReservationsDetails(@Query() dto: BookingBriefDetailsDto) {
    return await this.adminDashboardService.getReservationsDetails(dto);
  }
}
