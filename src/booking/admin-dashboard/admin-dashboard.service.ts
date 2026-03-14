import { BookingDetailsRepo, WinstonLogger } from '@aoap/aoap-data-layer';
import { BookingBriefDetailsDto } from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AdminDashboardService {
  private readonly context = AdminDashboardService.name;

  constructor(
    private readonly bookingDetailsRepo: BookingDetailsRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getAdminDashboard(dto: BookingBriefDetailsDto) {
    this.logger.log('Fetching admin dashboard', this.context, {
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    const bookingCount = await this.bookingDetailsRepo.getTotalBookingCount({
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    const totalConfirmedBookingCount =
      await this.bookingDetailsRepo.getTotalConfirmedBookingCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalCheckInCount =
      await this.bookingDetailsRepo.getTotalCheckInCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalCheckOutCount =
      await this.bookingDetailsRepo.getTotalCheckOutCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });

    const totalOccupiedCabinCount =
      await this.bookingDetailsRepo.getTotalOccupiedCabinCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalGuestCount = await this.bookingDetailsRepo.getTotalGuestCount({
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    const totalBookingAmount =
      await this.bookingDetailsRepo.getTotalBookingAmount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalBookingPaidAmount =
      await this.bookingDetailsRepo.getTotalBookingPaidAmount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalBookingRefundAmount =
      await this.bookingDetailsRepo.getTotalBookingRefundAmount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });

    const totalCancelBookingCount =
      await this.bookingDetailsRepo.getTotalCancelBookingCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });
    const totalRefundCount = await this.bookingDetailsRepo.getTotalRefundCount({
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    this.logger.log('Admin dashboard fetched successfully', this.context, {
      bookingCount: bookingCount,
      totalConfirmedBookingCount: totalConfirmedBookingCount,
      totalCheckInCount: totalCheckInCount,
      totalCheckOutCount: totalCheckOutCount,
      totalOccupiedCabinCount: totalOccupiedCabinCount,
      totalGuestCount: totalGuestCount,
      totalBookingAmount: totalBookingAmount,
      totalBookingPaidAmount: totalBookingPaidAmount,
      totalBookingRefundAmount: totalBookingRefundAmount,
      totalCancelBookingCount: totalCancelBookingCount,
      totalRefundCount: totalRefundCount,
    });

    return {
      success: true,
      message: 'Admin dashboard fetched successfully',
      data: {
        bookingCount: bookingCount,
        totalConfirmedBookingCount: totalConfirmedBookingCount,
        totalCheckInCount: totalCheckInCount,
        totalCheckOutCount: totalCheckOutCount,
        totalOccupiedCabinCount: totalOccupiedCabinCount,
        totalGuestCount: totalGuestCount,
        totalBookingAmount: totalBookingAmount,
        totalBookingPaidAmount: totalBookingPaidAmount,
        totalBookingRefundAmount: totalBookingRefundAmount,
        totalCancelBookingCount: totalCancelBookingCount,
        totalRefundCount: totalRefundCount,
      },
    };
  }

  async getReservationsDetails(dto: BookingBriefDetailsDto) {
    this.logger.log('Fetching reservations details', this.context, {
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    const totalConfirmedBookingCount =
      await this.bookingDetailsRepo.getTotalConfirmedBookingCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });

    const totalCheckInCount =
      await this.bookingDetailsRepo.getTotalCheckInCount({
        startDate: dto.startDate,
        endDate: dto.endDate,
      });

    this.logger.log('Reservations details fetched successfully', this.context, {
      totalConfirmedBookingCount: totalConfirmedBookingCount,
      totalCheckInCount: totalCheckInCount,
    });

    return {
      success: true,
      message: 'Reservatoins details fetched successfully',
      data: {
        totalConfirmedBookingCount: totalConfirmedBookingCount,
        totalCheckInCount: totalCheckInCount,
      },
    };
  }
}
