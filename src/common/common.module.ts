import { Module } from '@nestjs/common';
import { ConcernModule } from './concern/concern.module';
import { ContactModule } from './contact/contact.module';
import { ExpertAdviceModule } from './expert-advice/expert-advice.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { StaticPagesModule } from './static-pages/static-pages.module';
import { SystemConfigModule } from './system-config/system-config.module';

@Module({
  imports: [StaticPagesModule, SystemConfigModule, ConcernModule, ContactModule, ExpertAdviceModule, NewsletterModule],
})
export class CommonModule {}
