import { ApiProperty } from '@nestjs/swagger';

export class CreateEventMasterDto {
  @ApiProperty({ example: 1, description: 'EventType ID' })
  typeId: string;

  @ApiProperty({ example: 'Rock Festival' })
  name: string;

  @ApiProperty({ example: 'Annual rock music festival', required: false })
  description?: string;

  @ApiProperty({ example: 'EVT_ROCK2025', description: 'Unique event code' })
  eventCode: string;

  @ApiProperty({
    example: ['music', 'festival', 'rock'],
    description: 'List of keywords related to the event',
    required: false,
  })
  keywords?: string;

  @ApiProperty({ example: '2025-12-01T18:00:00Z' })
  startDate: Date;

  @ApiProperty({ example: '2025-12-01T23:59:59Z' })
  endDate: Date;

  @ApiProperty({ example: true, required: false })
  isActive?: boolean;
}

export class UpdateEventMasterDto {
  @ApiProperty({ example: 2, required: false })
  typeId?: string;

  @ApiProperty({ example: 'Jazz Night', required: false })
  name?: string;

  @ApiProperty({ example: 'Smooth jazz event', required: false })
  description?: string;

  @ApiProperty({ example: 'EVT_JAZZ2025', required: false })
  eventCode?: string;

  @ApiProperty({
    example: ['music', 'jazz', 'night'],
    required: false,
    description: 'List of keywords related to the event',
  })
  keywords?: string;

  @ApiProperty({ example: '2025-12-01T18:00:00Z', required: false })
  startDate?: Date;

  @ApiProperty({ example: '2025-12-01T23:59:59Z', required: false })
  endDate?: Date;

  @ApiProperty({ example: false, required: false })
  isActive?: boolean;
}
