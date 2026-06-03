import { CartModule as CartDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { CartPartialPaymentController } from './cart-partial-payment.controller';
import { PartialPaymentController } from './partial-payment.controller';
import { PartialPaymentRateLimitGuard } from './partial-payment-rate-limit.guard';
import { PartialPaymentService } from './partial-payment.service';

@Module({
  imports: [CartDataModule],
  controllers: [PartialPaymentController, CartPartialPaymentController],
  providers: [PartialPaymentService, PartialPaymentRateLimitGuard],
  exports: [PartialPaymentService],
})
export class PartialPaymentModule {}
