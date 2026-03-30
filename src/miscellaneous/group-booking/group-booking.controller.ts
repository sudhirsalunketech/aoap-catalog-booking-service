import {
  SubmitGroupBookingInquiryDto,
  SubmitGroupBookingInquiryResponseDto,
  FilterGroupBookingInquiryDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { GroupBookingService } from './group-booking.service';

@ApiTags('Group Booking Inquiry')
@Controller('catalog/group-booking')
export class GroupBookingController {
  private readonly context = GroupBookingController.name;

  constructor(
    private readonly groupBookingService: GroupBookingService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit group booking inquiry',
    description:
      'Submit a group booking inquiry form. The form collects event details (dates, guests, event type, activities), contact information, and company information. The data will be saved to the database and an email notification will be sent to the admin in the background.',
  })
  @ApiBody({
    type: SubmitGroupBookingInquiryDto,
    description: 'Group booking inquiry form data',
    examples: {
      example1: {
        summary: 'Sample group booking inquiry submission',
        value: {
          startDate: '2025-06-01',
          endDate: '2025-06-07',
          adultGuests: 4,
          childrenGuests: 2,
          eventType: 'Corporate Event',
          interestedActivities: ['Hiking', 'Fishing', 'Camping'],
          eventDescription:
            'We are planning a corporate retreat for our team...',
          firstName: 'John',
          lastName: 'Doe',
          phoneNo: '+11234567890',
          email: 'john.doe@example.com',
          companyName: 'Acme Corporation',
          title: 'Event Manager',
          privacyConsent: true,
          requestType: 'GROUP_BOOKING',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Group booking inquiry submission successful',
    type: SubmitGroupBookingInquiryResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: [
          'First name is required',
          'Last name is required',
          'Email must be a valid email address',
          'Phone number must be in E.164 format',
        ],
        error: 'Bad Request',
      },
    },
  })
  async submitGroupBookingInquiry(
    @Body() dto: SubmitGroupBookingInquiryDto,
  ): Promise<SubmitGroupBookingInquiryResponseDto> {
    this.logger.log(
      'Received group booking inquiry submission request',
      this.context,
      {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phoneNo: dto.phoneNo,
        eventType: dto.eventType,
      },
    );

    return await this.groupBookingService.submitGroupBookingInquiry(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get group booking inquiries with filters',
    description:
      'Retrieve group booking inquiries with optional filters, pagination, and sorting. Supports filtering by email, name, phone, company, event type, request type, status, sync status, date range, and more.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Paginated list of group booking inquiries with filters applied',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              inquiryId: { type: 'string', example: '123' },
              firstName: { type: 'string', example: 'John' },
              lastName: { type: 'string', example: 'Doe' },
              phoneNo: { type: 'string', example: '+11234567890' },
              email: { type: 'string', example: 'john.doe@example.com' },
              companyName: { type: 'string', example: 'Acme Corporation' },
              title: { type: 'string', example: 'Event Manager' },
              startDate: { type: 'string', example: '2025-06-01' },
              endDate: { type: 'string', example: '2025-06-07' },
              adultGuests: { type: 'number', example: 4 },
              childrenGuests: { type: 'number', example: 2 },
              eventType: { type: 'string', example: 'Corporate Event' },
              interestedActivities: {
                type: 'array',
                items: { type: 'string' },
              },
              eventDescription: {
                type: 'string',
                example: 'We are planning...',
              },
              requestType: { type: 'string', example: 'GROUP_BOOKING' },
              isSync: { type: 'boolean', example: false },
              status: { type: 'string', example: 'PENDING' },
              isActive: { type: 'boolean', example: true },
              createdAt: {
                type: 'string',
                example: '2025-01-15T10:30:00.000Z',
              },
              updatedAt: {
                type: 'string',
                example: '2025-01-15T10:30:00.000Z',
              },
            },
          },
        },
        pagination: {
          type: 'object',
          properties: {
            page: { type: 'number', example: 1 },
            limit: { type: 'number', example: 10 },
            total: { type: 'number', example: 100 },
            totalPages: { type: 'number', example: 10 },
            hasNext: { type: 'boolean', example: true },
            hasPrevious: { type: 'boolean', example: false },
          },
        },
      },
    },
  })
  async getInquiries(
    @Query() filterDto: FilterGroupBookingInquiryDto,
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
    this.logger.log(
      'Group booking inquiries requested with filters',
      this.context,
      {
        filters: filterDto,
      },
    );

    return await this.groupBookingService.getInquiriesWithFilters(filterDto);
  }
}
