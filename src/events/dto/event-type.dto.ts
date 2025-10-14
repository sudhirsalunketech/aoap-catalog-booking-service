import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsBoolean, MaxLength } from 'class-validator';

export class CreateEventTypeDto {
  @ApiProperty({
    example: 'CONCERT',
    description: 'Unique event type code (max 50 chars)',
  })
  @IsString()
  @MaxLength(50)
  typeCode: string;

  @ApiProperty({
    example: 'Concert',
    description: 'Display name for event type',
  })
  @IsString()
  @MaxLength(100)
  typeName: string;

  @ApiProperty({ example: 'Music concert events', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ example: 'admin', required: false })
  @IsOptional()
  @IsString()
  createdBy?: string;
}

export class UpdateEventTypeDto {
  @ApiProperty({ example: 'SPORTS', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  typeCode?: string;

  @ApiProperty({ example: 'Sports', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  typeName?: string;

  @ApiProperty({ example: 'Sports events', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: false, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ example: 'editor', required: false })
  @IsOptional()
  @IsString()
  updatedBy?: string;
}
