import { CommonModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { FormNotificationConfigService } from './form-notification-config.service';

@Module({
  imports: [CommonModule],
  providers: [FormNotificationConfigService],
  exports: [FormNotificationConfigService],
})
export class FormNotificationConfigModule {}
