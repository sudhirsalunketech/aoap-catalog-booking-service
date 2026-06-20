import {
  buildGuestCheckInWaiverS3Key,
  CreateGuestCheckInWaiverDto,
  CreateGuestCheckInWaiverInput,
  extractS3KeyFromUrl,
  GuestCheckInWaiverRepo,
  GuestCheckInWaiverResponseDto,
  mapGuestCheckInWaiverToResponse,
  resolveGuestCheckInWaiverS3EnvFolder,
  S3Service,
  UpdateGuestCheckInWaiverCheckInDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GuestCheckInWaiverService {
  private readonly context = GuestCheckInWaiverService.name;
  private readonly MAX_SIGNED_FILE_SIZE = 5 * 1024 * 1024;
  private readonly ALLOWED_SIGNED_FILE_EXTENSIONS = [
    'pdf',
    'jpg',
    'jpeg',
    'png',
  ];
  private readonly ALLOWED_SIGNED_FILE_MIME_TYPES = [
    'application/pdf',
    'image/jpeg',
    'image/png',
  ];
  private readonly SIGNED_FILE_URL_EXPIRES_IN = 900;

  constructor(
    private readonly guestCheckInWaiverRepo: GuestCheckInWaiverRepo,
    private readonly s3Service: S3Service,
    private readonly config: ConfigService,
    private readonly logger: WinstonLogger,
  ) {}

  async createWaiver(
    dto: CreateGuestCheckInWaiverDto,
    signedFile?: Express.Multer.File,
  ): Promise<{
    success: boolean;
    message: string;
    data: GuestCheckInWaiverResponseDto;
  }> {
    this.logger.log('Creating guest check-in waiver', this.context, {
      bookingGuestId: dto.bookingGuestId,
    });

    try {
      const signedFileUrl = await this.uploadSignedWaiverFile(
        dto.bookingGuestId,
        signedFile,
      );

      const payload: CreateGuestCheckInWaiverInput = {
        ...dto,
        signedFileUrl,
      };

      const record = await this.guestCheckInWaiverRepo.createWaiver(payload);
      const data = await this.enrichSignedFileUrl(
        mapGuestCheckInWaiverToResponse(record),
      );

      this.logger.log(
        'Guest check-in waiver created successfully',
        this.context,
        {
          recordId: data.recordId,
        },
      );

      return {
        success: true,
        message: 'Guest check-in waiver created successfully',
        data,
      };
    } catch (error) {
      this.logger.error(
        'Error creating guest check-in waiver',
        error.stack,
        this.context,
        { message: error.message, bookingGuestId: dto.bookingGuestId },
      );
      throw error;
    }
  }

  async updateCheckIn(
    recordId: number,
    dto: UpdateGuestCheckInWaiverCheckInDto,
  ): Promise<{
    success: boolean;
    message: string;
    data: GuestCheckInWaiverResponseDto;
  }> {
    this.logger.log('Updating guest check-in status', this.context, {
      recordId,
      checkedIn: dto.checkedIn,
    });

    try {
      const record = await this.guestCheckInWaiverRepo.updateCheckIn(
        recordId,
        dto,
      );
      const data = await this.enrichSignedFileUrl(
        mapGuestCheckInWaiverToResponse(record),
      );

      this.logger.log(
        'Guest check-in status updated successfully',
        this.context,
        {
          recordId,
        },
      );

      return {
        success: true,
        message: 'Guest check-in status updated successfully',
        data,
      };
    } catch (error) {
      this.logger.error(
        'Error updating guest check-in status',
        error.stack,
        this.context,
        { message: error.message, recordId },
      );
      throw error;
    }
  }

  async getWaiverByGuest(bookingGuestId: number): Promise<{
    success: boolean;
    message: string;
    data: GuestCheckInWaiverResponseDto;
  }> {
    this.logger.log(
      'Fetching latest guest check-in waiver by guest',
      this.context,
      {
        bookingGuestId,
      },
    );

    try {
      const record =
        await this.guestCheckInWaiverRepo.findLatestByBookingGuestId(
          bookingGuestId,
        );
      const data = await this.enrichSignedFileUrl(
        mapGuestCheckInWaiverToResponse(record),
      );

      return {
        success: true,
        message: 'Guest check-in waiver retrieved successfully',
        data,
      };
    } catch (error) {
      this.logger.error(
        'Error fetching guest check-in waiver by guest',
        error.stack,
        this.context,
        { message: error.message, bookingGuestId },
      );
      throw error;
    }
  }

  async getWaiverById(recordId: number): Promise<{
    success: boolean;
    message: string;
    data: GuestCheckInWaiverResponseDto;
  }> {
    this.logger.log('Fetching guest check-in waiver by ID', this.context, {
      recordId,
    });

    try {
      const record = await this.guestCheckInWaiverRepo.findByRecordId(recordId);
      const data = await this.enrichSignedFileUrl(
        mapGuestCheckInWaiverToResponse(record),
      );

      return {
        success: true,
        message: 'Guest check-in waiver retrieved successfully',
        data,
      };
    } catch (error) {
      this.logger.error(
        'Error fetching guest check-in waiver by ID',
        error.stack,
        this.context,
        { message: error.message, recordId },
      );
      throw error;
    }
  }

  async deleteWaiver(recordId: number): Promise<{
    success: boolean;
    message: string;
    data: GuestCheckInWaiverResponseDto;
  }> {
    this.logger.log('Soft deleting guest check-in waiver', this.context, {
      recordId,
    });

    try {
      const record = await this.guestCheckInWaiverRepo.softDelete(recordId);
      const data = await this.enrichSignedFileUrl(
        mapGuestCheckInWaiverToResponse(record),
      );

      this.logger.log(
        'Guest check-in waiver deleted successfully',
        this.context,
        {
          recordId,
        },
      );

      return {
        success: true,
        message: 'Guest check-in waiver deleted successfully',
        data,
      };
    } catch (error) {
      this.logger.error(
        'Error deleting guest check-in waiver',
        error.stack,
        this.context,
        { message: error.message, recordId },
      );
      throw error;
    }
  }

  private async uploadSignedWaiverFile(
    bookingGuestId: number,
    file?: Express.Multer.File,
  ): Promise<string> {
    if (!file?.buffer?.length) {
      throw new BadRequestException(
        'signedFileUrl file is required. Upload a PDF, JPG, or PNG via multipart/form-data.',
      );
    }

    if (file.size > this.MAX_SIGNED_FILE_SIZE) {
      throw new BadRequestException(
        `signedFileUrl exceeds the maximum size of ${this.MAX_SIGNED_FILE_SIZE / (1024 * 1024)} MB.`,
      );
    }

    const fileExtension = file.originalname?.split('.').pop()?.toLowerCase();
    const isValidExtension =
      fileExtension &&
      this.ALLOWED_SIGNED_FILE_EXTENSIONS.includes(fileExtension);
    const isValidMimeType =
      file.mimetype &&
      this.ALLOWED_SIGNED_FILE_MIME_TYPES.includes(file.mimetype);

    if (!isValidExtension || !isValidMimeType) {
      throw new BadRequestException(
        'Invalid signedFileUrl file type. Only PDF, JPG, and PNG files are allowed.',
      );
    }

    const envFolder = resolveGuestCheckInWaiverS3EnvFolder(
      this.config.get<string>('APP_ENV'),
    );
    const key = buildGuestCheckInWaiverS3Key(
      envFolder,
      bookingGuestId,
      fileExtension,
    );

    this.logger.log('Uploading signed waiver to private S3', this.context, {
      bookingGuestId,
      key,
      fileName: file.originalname,
    });

    const { url } = await this.s3Service.putObject(key, file.buffer);

    this.logger.log('Signed waiver uploaded to private S3', this.context, {
      bookingGuestId,
      key,
      url,
    });

    return url;
  }

  private async enrichSignedFileUrl(
    data: GuestCheckInWaiverResponseDto,
  ): Promise<GuestCheckInWaiverResponseDto> {
    if (!data.signedFileUrl) {
      return data;
    }

    const key = extractS3KeyFromUrl(data.signedFileUrl);
    if (!key) {
      return data;
    }

    try {
      const signedUrl = await this.s3Service.getSignedUrlForGet(
        key,
        this.SIGNED_FILE_URL_EXPIRES_IN,
      );
      return { ...data, signedFileUrl: signedUrl };
    } catch (error) {
      this.logger.warn(
        'Failed to generate presigned URL for signed waiver file',
        this.context,
        {
          signedFileUrl: data.signedFileUrl,
          error: error instanceof Error ? error.message : String(error),
        },
      );
      return data;
    }
  }
}
