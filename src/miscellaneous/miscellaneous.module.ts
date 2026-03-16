import { Module } from '@nestjs/common';
import { ConcernModule } from './concern/concern.module';
import { ContactModule } from './contact/contact.module';
import { ExpertAdviceModule } from './expert-advice/expert-advice.module';
import { GroupBookingModule } from './group-booking/group-booking.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { CareerModule } from './career/career.module';

@Module({
  imports: [
    ConcernModule,
    ContactModule,
    ExpertAdviceModule,
    GroupBookingModule,
    NewsletterModule,
    CareerModule,
  ],
})
export class MiscellaneousModule {}
