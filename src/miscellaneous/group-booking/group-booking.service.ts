import {
  GroupBookingInquiryRepo,
  SubmitGroupBookingInquiryDto,
  SubmitGroupBookingInquiryResponseDto,
  FilterGroupBookingInquiryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class GroupBookingService {
  private readonly context = GroupBookingService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly groupBookingInquiryRepo: GroupBookingInquiryRepo,
  ) {}

  async submitGroupBookingInquiry(
    dto: SubmitGroupBookingInquiryDto,
  ): Promise<SubmitGroupBookingInquiryResponseDto> {
    this.logger.log('Processing group booking inquiry submission...', this.context, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phoneNo: dto.phoneNo,
      eventType: dto.eventType,
    });

    try {
      // Save to database
      const inquiry = await this.groupBookingInquiryRepo.submitGroupBookingInquiry(dto);

      const response: SubmitGroupBookingInquiryResponseDto = {
        success: true,
        message: 'Thank you for your inquiry! We will get back to you soon.',
        submittedAt: inquiry.createdAt.toISOString(),
      };

      this.logger.log(
        'Group booking inquiry submission processed successfully',
        this.context,
        {
          submittedAt: response.submittedAt,
          inquiryId: inquiry.inquiryId,
          email: inquiry.email,
        },
      );

      return response;
    } catch (error) {
      this.logger.error(
        'Failed to process group booking inquiry submission',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { inquiry: dto },
      );
      throw error;
    }
  }

  /**
   * Get all group booking inquiries (admin only)
   */
  async getAllInquiries(): Promise<any[]> {
    try {
      const inquiries = await this.groupBookingInquiryRepo.findAll();
      return inquiries.map((inquiry) => ({
        inquiryId: inquiry.inquiryId,
        firstName: inquiry.firstName,
        lastName: inquiry.lastName,
        phoneNo: inquiry.phoneNo,
        email: inquiry.email,
        companyName: inquiry.companyName,
        title: inquiry.title,
        startDate: inquiry.startDate,
        endDate: inquiry.endDate,
        adultGuests: inquiry.adultGuests,
        childrenGuests: inquiry.childrenGuests,
        eventType: inquiry.eventType,
        interestedActivities: inquiry.interestedActivities,
        eventDescription: inquiry.eventDescription,
        requestType: inquiry.requestType,
        isSync: inquiry.isSync,
        status: inquiry.status,
        isActive: inquiry.isActive,
        createdAt: inquiry.createdAt.toISOString(),
        updatedAt: inquiry.updatedAt.toISOString(),
      }));
    } catch (error) {
      this.logger.error(
        'Failed to read group booking inquiries from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
      );
      return [];
    }
  }

  /**
   * Get group booking inquiries with filters and pagination
   */
  async getInquiriesWithFilters(
    filterDto: FilterGroupBookingInquiryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
  }> {
    try {
      const result = await this.groupBookingInquiryRepo.findWithFilters(filterDto);
      return {
        data: result.data.map((inquiry) => ({
          inquiryId: inquiry.inquiryId,
          firstName: inquiry.firstName,
          lastName: inquiry.lastName,
          phoneNo: inquiry.phoneNo,
          email: inquiry.email,
          companyName: inquiry.companyName,
          title: inquiry.title,
          startDate: inquiry.startDate ? inquiry.startDate.toISOString().split('T')[0] : null,
          endDate: inquiry.endDate ? inquiry.endDate.toISOString().split('T')[0] : null,
          adultGuests: inquiry.adultGuests,
          childrenGuests: inquiry.childrenGuests,
          eventType: inquiry.eventType,
          interestedActivities: inquiry.interestedActivities,
          eventDescription: inquiry.eventDescription,
          requestType: inquiry.requestType,
          isSync: inquiry.isSync,
          status: inquiry.status,
          isActive: inquiry.isActive,
          createdAt: inquiry.createdAt.toISOString(),
          updatedAt: inquiry.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      };
    } catch (error) {
      this.logger.error(
        'Failed to read group booking inquiries with filters from database',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { filters: filterDto },
      );
      throw error;
    }
  }
}
