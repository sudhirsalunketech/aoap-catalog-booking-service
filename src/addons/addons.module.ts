import { Module } from '@nestjs/common';
import { AddonsController } from './addons.controller';
import { AddonsService } from './addons.service';
import { AddonsAdminNotificationService } from './addons-admin-notification.service';
import { AddonsDataModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [AddonsDataModule],
  controllers: [AddonsController],
  providers: [AddonsService, AddonsAdminNotificationService],
  exports: [AddonsService],
})
export class AddonsModule {}
