import { Module } from '@nestjs/common';
import { ExpertAdviceController } from './expert-advice.controller';
import { ExpertAdviceService } from './expert-advice.service';

@Module({
  controllers: [ExpertAdviceController],
  providers: [ExpertAdviceService],
})
export class ExpertAdviceModule {}

