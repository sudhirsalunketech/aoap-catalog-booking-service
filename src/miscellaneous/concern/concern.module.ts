import { CommonModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { ConcernController } from './concern.controller';
import { ConcernService } from './concern.service';

@Module({
  imports: [S3Module, CommonModule, FormNotificationConfigModule],
  controllers: [ConcernController],
  providers: [ConcernService],
  exports: [ConcernService],
})
export class ConcernModule {}
