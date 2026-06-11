import { Module } from '@nestjs/common';
import { CommonModule, ExportModule } from '@aoap/aoap-data-layer';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { NewsletterController } from './newsletter.controller';
import { NewsletterService } from './newsletter.service';

@Module({
  imports: [CommonModule, ExportModule, FormNotificationConfigModule],
  controllers: [NewsletterController],
  providers: [NewsletterService],
})
export class NewsletterModule {}
