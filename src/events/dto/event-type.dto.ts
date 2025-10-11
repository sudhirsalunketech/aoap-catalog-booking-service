import { ApiProperty } from '@nestjs/swagger';

export class CreateEventTypeDto {
  @ApiProperty({ example: 'CONCERT', description: 'Unique event type code' })
  typeCode: string;

  @ApiProperty({ example: 'Music concert events', required: false })
  description?: string;

  @ApiProperty({ example: true, required: false })
  isActive?: boolean;
}

export class UpdateEventTypeDto {
  @ApiProperty({ example: 'SPORTS', required: false })
  typeCode?: string;

  @ApiProperty({ example: 'Sports events', required: false })
  description?: string;

  @ApiProperty({ example: false, required: false })
  isActive?: boolean;
}
