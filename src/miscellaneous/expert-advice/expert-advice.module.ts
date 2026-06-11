import { Module } from '@nestjs/common';
import { CommonModule, ExportModule } from '@aoap/aoap-data-layer';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { ExpertAdviceController } from './expert-advice.controller';
import { ExpertAdviceService } from './expert-advice.service';

@Module({
  imports: [CommonModule, ExportModule, FormNotificationConfigModule],
  controllers: [ExpertAdviceController],
  providers: [ExpertAdviceService],
})
export class ExpertAdviceModule {}
