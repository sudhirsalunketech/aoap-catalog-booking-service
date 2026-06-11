import { Module } from '@nestjs/common';
import { CommonModule } from '@aoap/aoap-data-layer';
import { FormNotificationConfigModule } from '@/common/form-notification/form-notification-config.module';
import { GroupBookingController } from './group-booking.controller';
import { GroupBookingService } from './group-booking.service';

@Module({
  imports: [CommonModule, FormNotificationConfigModule],
  controllers: [GroupBookingController],
  providers: [GroupBookingService],
})
export class GroupBookingModule {}
