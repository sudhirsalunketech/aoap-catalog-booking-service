import { Module } from '@nestjs/common';
import { AdminTestimonialsService } from './admin-testimonials.service';
import { AdminTestimonialsController } from './admin-testimonials.controller';
import { BookingsModule, ExportModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [BookingsModule, ExportModule],
  providers: [AdminTestimonialsService],
  controllers: [AdminTestimonialsController],
})
export class AdminTestimonialsModule {}
