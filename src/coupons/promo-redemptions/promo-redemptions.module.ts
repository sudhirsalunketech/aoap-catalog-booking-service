import { PromoCouponDataModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { PromoRedemptionsController } from './promo-redemptions.controller';
import { PromoRedemptionsService } from './promo-redemptions.service';

@Module({
  imports: [PromoCouponDataModule],
  providers: [PromoRedemptionsService],
  controllers: [PromoRedemptionsController],
})
export class PromoRedemptionsModule {}
