import { IsInt, IsOptional, IsPositive, IsString } from 'class-validator';

/**
 * Simple filter DTO for admin booking payments listing/export.
 * Currently supports filtering by bookingId only (required for now),
 * plus optional pagination fields for future use.
 */
export class FindAllBookingPaymentsDto {
  @IsString()
  bookingId: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  page?: number;

  @IsOptional()
  @IsInt()
  @IsPositive()
  limit?: number;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  paymentType?: string;

  @IsOptional()
  @IsString()
  direction?: string;
}

