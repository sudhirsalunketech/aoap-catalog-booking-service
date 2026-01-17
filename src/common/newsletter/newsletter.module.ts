import { Module } from '@nestjs/common';
import { CommonModule } from '@aoap/aoap-data-layer';
import { NewsletterController } from './newsletter.controller';
import { NewsletterService } from './newsletter.service';

@Module({
  imports: [CommonModule],
  controllers: [NewsletterController],
  providers: [NewsletterService],
})
export class NewsletterModule {}

