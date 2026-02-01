import { Module } from '@nestjs/common';
import { CommonModule } from '@aoap/aoap-data-layer';
import { ExpertAdviceController } from './expert-advice.controller';
import { ExpertAdviceService } from './expert-advice.service';

@Module({
  imports: [CommonModule],
  controllers: [ExpertAdviceController],
  providers: [ExpertAdviceService],
})
export class ExpertAdviceModule {}

