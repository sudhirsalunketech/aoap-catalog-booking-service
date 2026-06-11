import { Module } from '@nestjs/common';
import { CommonModule, ExportModule } from '@aoap/aoap-data-layer';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { ContactController } from './contact.controller';
import { ContactService } from './contact.service';

@Module({
  imports: [CommonModule, ExportModule, FormNotificationConfigModule],
  controllers: [ContactController],
  providers: [ContactService],
})
export class ContactModule {}
