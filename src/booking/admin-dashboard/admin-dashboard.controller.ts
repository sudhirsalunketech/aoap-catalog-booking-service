import { AdminBookingService } from '@/booking/admin-booking/admin-booking.service';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminDashboardService } from './admin-dashboard.service';
import { BookingBriefDetailsDto } from '@aoap/aoap-data-layer';

@ApiTags('Admin Dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly adminDashboardService: AdminDashboardService) {}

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
