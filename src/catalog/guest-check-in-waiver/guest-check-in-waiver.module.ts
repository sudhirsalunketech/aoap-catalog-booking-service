import { GuestCheckInWaiverModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { GuestCheckInWaiverController } from './guest-check-in-waiver.controller';
import { GuestCheckInWaiverService } from './guest-check-in-waiver.service';

@Module({
  imports: [GuestCheckInWaiverModule, S3Module],
  controllers: [GuestCheckInWaiverController],
  providers: [GuestCheckInWaiverService],
  exports: [GuestCheckInWaiverService],
})
export class GuestCheckInWaiverApiModule {}
