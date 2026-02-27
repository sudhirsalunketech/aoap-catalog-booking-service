import { AdminBookingService } from '@/booking/admin-booking/admin-booking.service';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Admin Dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(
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
}

