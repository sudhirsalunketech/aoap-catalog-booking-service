import { CommonModule, ExportModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { CareerController } from './career.controller';
import { CareerService } from './career.service';

@Module({
  imports: [S3Module, CommonModule, ExportModule, FormNotificationConfigModule],
  controllers: [CareerController],
  providers: [CareerService],
})
export class CareerModule {}
