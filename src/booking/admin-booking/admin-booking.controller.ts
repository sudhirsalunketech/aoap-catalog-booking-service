import {
  AdminBookingCheckGuestDto,
  AdminBookingGuestDto,
  AdminBookingGuestResponseDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  // TODO: Uncomment when createdBy/updatedBy tracking is needed
  // Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminBookingService } from './admin-booking.service';

@ApiTags('Admin Booking')
@Controller('admin/booking')
// TODO: Uncomment below guards after testing
// @UseGuards(AuthGuard('jwt'))
// @ApiBearerAuth('JWT-auth')
export class AdminBookingController {
  constructor(private readonly adminBookingService: AdminBookingService) {}

  @Get('check-guest')
  @ApiOperation({
    summary: 'Check if guest exists by email or mobile',
    description:
      'Fetches guest data if exists. Returns guest information with profile if found, otherwise returns null.',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    description: 'Email address to check',
    example: 'john.doe@example.com',
  })
  @ApiQuery({
    name: 'mobile',
    required: false,
    description: 'Mobile number to check',
    example: '+911234567890',
  })
  @ApiResponse({
    status: 200,
    description: 'Guest found or not found',
    schema: {
      type: 'object',
      properties: {
        exists: { type: 'boolean', example: true },
        guest: {
          type: 'object',
          nullable: true,
          properties: {
            guestId: { type: 'string', example: 'g12345' },
            email: { type: 'string', example: 'john.doe@example.com' },
            mobile: { type: 'string', example: '+911234567890' },
            firstName: { type: 'string', example: 'John', nullable: true },
            lastName: { type: 'string', example: 'Doe', nullable: true },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - neither email nor mobile provided',
  })
  async checkGuest(@Query() query: AdminBookingCheckGuestDto) {
    if (!query.email && !query.mobile) {
      throw new BadRequestException('Either email or mobile must be provided');
    }

    const guest = await this.adminBookingService.checkGuest(query);

    if (guest) {
      return {
        exists: true,
        guest: {
          guestId: guest.guestId,
          email: guest.email,
          mobile: guest.mobile,
          firstName: guest.profile?.firstName || null,
          lastName: guest.profile?.lastName || null,
        },
      };
    }

    return {
      exists: false,
      guest: null,
    };
  }

  @Post('guest')
  @ApiOperation({
    summary: 'Create or update guest for admin booking',
    description:
      'Checks if guest exists by email or mobile. If exists, updates data if there are changes. If not exists, creates new guest with profile.',
  })
  @ApiBody({
    type: AdminBookingGuestDto,
    description: 'Guest data to create or update',
    examples: {
      example1: {
        summary: 'Create new guest',
        value: {
          email: 'john.doe@example.com',
          mobile: '+911234567890',
          firstName: 'John',
          lastName: 'Doe',
        },
      },
      example2: {
        summary: 'Update existing guest',
        value: {
          email: 'john.doe@example.com',
          mobile: '+911234567890',
          firstName: 'John',
          lastName: 'Doe Updated',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Guest created or updated successfully',
    type: AdminBookingGuestResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation error',
  })
  async createOrUpdateGuest(
    @Body() dto: AdminBookingGuestDto,
    // @Req() req: any, // TODO: Uncomment when createdBy/updatedBy tracking is needed
  ): Promise<AdminBookingGuestResponseDto> {
    // TODO: Uncomment when createdBy/updatedBy tracking is needed
    // const staffId = req?.user?.userId || req?.user?.sub;
    return await this.adminBookingService.createOrUpdateGuest(dto);
  }
}
