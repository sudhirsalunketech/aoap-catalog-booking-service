import { ApiProperty } from '@nestjs/swagger';

export class CreateEventMasterDto {
  @ApiProperty({ example: 1, description: 'EventType ID (foreign key)' })
  typeId: number;

  @ApiProperty({ example: 'EVT_ROCK2025', description: 'Unique event code' })
  eventCode: string;

  @ApiProperty({ example: 'Rock Festival', description: 'Event title' })
  title: string;

  @ApiProperty({ example: 'Annual rock music festival', required: false })
  description?: string;

  @ApiProperty({
    example: ['https://example.com/image1.jpg'],
    description: 'Array of image URLs',
    isArray: true,
  })
  images?: string[];

  @ApiProperty({
    example: 'music,festival,rock',
    description: 'List of keywords related to the event',
    required: false,
  })
  keywords?: string;

  @ApiProperty({
    example: 'John Doe',
    description: 'Event promoter name',
  })
  promoter: string;

  @ApiProperty({
    example: 'Mumbai, India',
    description: 'Event location',
    required: false,
  })
  location?: string;

  @ApiProperty({
    example: 'Test content for event',
    description: 'HTML or text content for the event',
  })
  content: string;

  @ApiProperty({
    example: 'https://example.com/content.html',
    description: 'External content HTML URL',
    required: false,
  })
  contentUrl?: string;

  @ApiProperty({ example: '2025-12-01T18:00:00Z' })
  startDate: Date;

  @ApiProperty({ example: '2025-12-01T23:59:59Z' })
  endDate: Date;

  @ApiProperty({
    example: { sponsor: 'XYZ', capacity: 10000 },
    description: 'Additional event metadata (JSON)',
    required: false,
  })
  additionalInfo?: Record<string, any>;

  @ApiProperty({ example: true, required: false })
  isActive?: boolean;
}

export class UpdateEventMasterDto {
  @ApiProperty({ example: 2, required: false })
  typeId?: number;

  @ApiProperty({ example: 'Jazz Night', required: false })
  title?: string;

  @ApiProperty({ example: 'Smooth jazz event', required: false })
  description?: string;

  @ApiProperty({ example: 'EVT_JAZZ2025', required: false })
  eventCode?: string;

  eventType?: any;

  @ApiProperty({
    example: 'music,jazz,night',
    required: false,
    description: 'List of keywords related to the event',
  })
  keywords?: string;

  @ApiProperty({
    example: ['https://example.com/jazz1.jpg', 'https://example.com/jazz2.jpg'],
    required: false,
  })
  images?: string[];

  @ApiProperty({
    example: ['https://example.com/jazz1.jpg', 'https://example.com/jazz2.jpg'],
    required: false,
  })
  existingImages?: string[];

  @ApiProperty({
    example: ['https://example.com/jazz1.jpg', 'https://example.com/jazz2.jpg'],
    required: false,
  })
  deletedImages?: string[];

  @ApiProperty({ example: '2025-12-01T18:00:00Z', required: false })
  startDate?: Date;

  @ApiProperty({ example: '2025-12-01T23:59:59Z', required: false })
  endDate?: Date;

  @ApiProperty({ example: 'John Doe', required: false })
  promoter?: string;

  @ApiProperty({ example: 'Delhi, India', required: false })
  location?: string;

  @ApiProperty({ example: 'Updated event content', required: false })
  content?: string;

  @ApiProperty({ example: 'https://example.com/content.html', required: false })
  contentUrl?: string;

  @ApiProperty({
    example: { sponsor: 'New Sponsor' },
    required: false,
    description: 'Additional metadata',
  })
  additionalInfo?: Record<string, any>;

  @ApiProperty({ example: false, required: false })
  isActive?: boolean;
}
