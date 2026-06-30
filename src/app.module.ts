import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { BookingModule } from '@/booking/booking.module';
import { PromoCouponRulesModule } from '@/coupons/promo-coupon-rules/promo-coupon-rules.module';
import { PromoCouponValidityModule } from '@/coupons/promo-coupon-validity/promo-coupon-validity.module';
import { PromoCouponsModule } from '@/coupons/promo-coupons/promo-coupons.module';
import {
  AwsModule,
  PostgresConnectionModule,
  WinstonLoggingModule,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CartModule } from './cart/cart.module';
import { CatalogModule } from './catalog/catalog.module';
import { CatalogPolicyModule } from './catalog/policy/product-policy.module';
import { CatalogImagesModule } from './catalog/catalog-images/catalog-images.module';
import { GuestCheckInWaiverApiModule } from './catalog/guest-check-in-waiver/guest-check-in-waiver.module';
import { CommonModule } from './common/common.module';
import { MiscellaneousModule } from './miscellaneous/miscellaneous.module';
import { PromoCouponApplicabilityModule } from './coupons/promo-coupon-applicability/promo-coupon-applicability.module';
import { PromoRedemptionsModule } from './coupons/promo-redemptions/promo-redemptions.module';
import { EventsModule } from './events/events.module';
import { MasterModule } from './master/master.module';
import { PartialPaymentModule } from './partial-payment/partial-payment.module';
import { CalendarAvailabilityModule } from './calendar-availability/calendar-availability.module';
import { ActivitiesModule } from './activities/activities.module';
import { AddonsModule } from './addons/addons.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PostgresConnectionModule.forRoot(),
    CatalogModule, // ✅ this handles ProductCatalogRepo + Service + Controller
    MiscellaneousModule, // ✅ Miscellaneous modules (concern, contact, expert-advice, newsletter, group-booking)
    EventsModule,
    BookingModule,
    MasterModule,
    CatalogPolicyModule,
    CatalogImagesModule,
    GuestCheckInWaiverApiModule,
    CartModule, // ✅ Cart service with all APIs
    AwsModule.forRoot(),
    WinstonLoggingModule.register({ serviceName: 'booking' }),
    CommonModule,
    PromoCouponsModule,
    PromoCouponApplicabilityModule,
    PromoRedemptionsModule,
    PromoCouponRulesModule,
    PromoCouponValidityModule,
    PromoCouponApplicabilityModule,
    PromoRedemptionsModule,
    PromoCouponRulesModule,
    PromoCouponValidityModule,
    ActivitiesModule,
    PartialPaymentModule,
    CalendarAvailabilityModule,
    AddonsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
