import {
  CreateGuestCheckInWaiverDto,
  GUEST_CHECK_IN_WAIVER_SUCCESS_EXAMPLE,
  GuestCheckInWaiverResponseDto,
  UpdateGuestCheckInWaiverCheckInDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { GuestCheckInWaiverService } from './guest-check-in-waiver.service';

@ApiTags('Guest Check-In Waiver')
@ApiBearerAuth('JWT-auth')
@Controller('catalog/guest-check-in-waiver')
export class GuestCheckInWaiverController {
  constructor(
    private readonly guestCheckInWaiverService: GuestCheckInWaiverService,
  ) {}

  @Post()
  @HttpCode(201)
  @UseInterceptors(FileInterceptor('signedFileUrl'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Create guest check-in waiver record',
    description:
      'Creates a waiver record and uploads the signed document to private S3 storage via the signedFileUrl file field.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['bookingGuestId', 'waiverSigned', 'signedFileUrl'],
      properties: {
        bookingGuestId: {
          type: 'number',
          example: 101,
          description: 'Booking guest ID',
        },
        waiverSigned: {
          type: 'boolean',
          example: true,
          description: 'Whether the guest has signed the waiver',
        },
        waiverSignedAt: {
          type: 'string',
          format: 'date-time',
          example: '2026-06-17T10:00:00Z',
          description: 'Timestamp when the waiver was signed',
        },
        signedFileUrl: {
          type: 'string',
          format: 'binary',
          description:
            'Signed waiver document (PDF, JPG, or PNG). Stored in private S3.',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Guest check-in waiver created successfully',
    schema: { example: GUEST_CHECK_IN_WAIVER_SUCCESS_EXAMPLE },
  })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 404, description: 'Booking guest not found' })
  async createWaiver(
    @Body() dto: CreateGuestCheckInWaiverDto,
    @UploadedFile() signedFileUrl?: Express.Multer.File,
  ) {
    return this.guestCheckInWaiverService.createWaiver(dto, signedFileUrl);
  }

  @Get('guest/:bookingGuestId')
  @ApiOperation({
    summary: 'Get latest guest check-in waiver by booking guest ID',
  })
  @ApiParam({
    name: 'bookingGuestId',
    description: 'Booking guest ID',
    example: 101,
  })
  @ApiResponse({
    status: 200,
    description: 'Guest check-in waiver retrieved successfully',
    type: GuestCheckInWaiverResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Waiver record not found' })
  async getWaiverByGuest(
    @Param('bookingGuestId', ParseIntPipe) bookingGuestId: number,
  ) {
    return this.guestCheckInWaiverService.getWaiverByGuest(bookingGuestId);
  }

  @Put(':recordId/check-in')
  @ApiOperation({ summary: 'Update guest check-in status' })
  @ApiParam({
    name: 'recordId',
    description: 'Guest check-in waiver record ID',
    example: 1,
  })
  @ApiBody({ type: UpdateGuestCheckInWaiverCheckInDto })
  @ApiResponse({
    status: 200,
    description: 'Guest check-in status updated successfully',
    type: GuestCheckInWaiverResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Waiver record not found' })
  async updateCheckIn(
    @Param('recordId', ParseIntPipe) recordId: number,
    @Body() dto: UpdateGuestCheckInWaiverCheckInDto,
  ) {
    return this.guestCheckInWaiverService.updateCheckIn(recordId, dto);
  }

  @Get(':recordId')
  @ApiOperation({ summary: 'Get guest check-in waiver by record ID' })
  @ApiParam({
    name: 'recordId',
    description: 'Guest check-in waiver record ID',
    example: 1,
  })
  @ApiResponse({
    status: 200,
    description: 'Guest check-in waiver retrieved successfully',
    type: GuestCheckInWaiverResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Waiver record not found' })
  async getWaiverById(@Param('recordId', ParseIntPipe) recordId: number) {
    return this.guestCheckInWaiverService.getWaiverById(recordId);
  }

  @Delete(':recordId')
  @ApiOperation({ summary: 'Soft delete guest check-in waiver record' })
  @ApiParam({
    name: 'recordId',
    description: 'Guest check-in waiver record ID',
    example: 1,
  })
  @ApiResponse({
    status: 200,
    description: 'Guest check-in waiver deleted successfully',
  })
  @ApiResponse({ status: 404, description: 'Waiver record not found' })
  async deleteWaiver(@Param('recordId', ParseIntPipe) recordId: number) {
    return this.guestCheckInWaiverService.deleteWaiver(recordId);
  }
}
