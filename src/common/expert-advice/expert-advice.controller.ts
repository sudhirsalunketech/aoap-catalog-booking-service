import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  SubmitExpertAdviceDto,
  SubmitExpertAdviceResponseDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { ExpertAdviceService } from './expert-advice.service';

@ApiTags('Expert Advice')
@Controller('website/expert-advice')
export class ExpertAdviceController {
  private readonly context = ExpertAdviceController.name;

  constructor(
    private readonly expertAdviceService: ExpertAdviceService,
    private readonly logger: WinstonLogger,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit expert advice request',
    description:
      'Submit a request for expert advice. The form collects information about group size, trip type, Side-by-Side (SxS) experience, priorities, name, and contact information. The data will be logged and an email notification will be sent to the admin.',
  })
  @ApiBody({
    type: SubmitExpertAdviceDto,
    description: 'Expert advice request data',
    examples: {
      example1: {
        summary: 'Sample expert advice request',
        value: {
          groupSize: '4',
          tripType: 'Family Vacation',
          sxsExperience: 'Beginner',
          priority: 'Safety',
          name: 'John Doe',
          email: 'john.doe@example.com',
          phone: '+11234567890',
          smsConsent: true,
          privacyConsent: true,
        },
      },
      example2: {
        summary: 'Another example with email only',
        value: {
          groupSize: '8',
          tripType: 'Adventure Trip',
          sxsExperience: 'Intermediate',
          priority: 'Fun and Excitement',
          name: 'Jane Smith',
          email: 'jane.smith@example.com',
          smsConsent: false,
          privacyConsent: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Expert advice request submitted successfully',
    type: SubmitExpertAdviceResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Validation failed',
    schema: {
      type: 'object',
      example: {
        statusCode: 400,
        message: [
          'Group size is required',
          'Trip type is required',
          'SxS experience is required',
          'Priority is required',
          'Name is required',
          'Contact information is required',
        ],
        error: 'Bad Request',
      },
    },
  })
  async submitExpertAdvice(
    @Body() dto: SubmitExpertAdviceDto,
  ): Promise<SubmitExpertAdviceResponseDto> {
    this.logger.log('Received expert advice request', this.context, {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      groupSize: dto.groupSize,
    });

    return await this.expertAdviceService.submitExpertAdvice(dto);
  }
}

