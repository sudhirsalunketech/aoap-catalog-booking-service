import { Module } from '@nestjs/common';
import { AddonsController } from './addons.controller';
import { AddonsService } from './addons.service';
import { AddonsAdminNotificationService } from './addons-admin-notification.service';
import { AddonsDataModule, S3Module } from '@aoap/aoap-data-layer';

@Module({
  imports: [AddonsDataModule, S3Module],
  controllers: [AddonsController],
  providers: [AddonsService, AddonsAdminNotificationService],
  exports: [AddonsService],
})
export class AddonsModule {}
