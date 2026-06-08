import { Module } from '@nestjs/common';
import { ConcernModule } from './concern/concern.module';
import { ContactModule } from './contact/contact.module';
import { ExpertAdviceModule } from './expert-advice/expert-advice.module';
import { GroupBookingModule } from './group-booking/group-booking.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { CareerModule } from './career/career.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { CampaignsStepsModule } from './campaigns-steps/campaigns-steps.module';
import { CampaignsSubmissionsModule } from './campaigns-submissions/campaigns-submissions.module';

@Module({
  imports: [
    ConcernModule,
    ContactModule,
    ExpertAdviceModule,
    GroupBookingModule,
    NewsletterModule,
    CareerModule,
    CampaignsModule,
    CampaignsStepsModule,
    CampaignsSubmissionsModule,
  ],
})
export class MiscellaneousModule {}
