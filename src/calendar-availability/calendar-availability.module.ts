import { CalendarAvailabilityController } from '@/calendar-availability/calendar-availability.controller';
import { CalendarAvailabilityService } from '@/calendar-availability/calendar-availability.service';
import { CommonModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';

@Module({
  imports: [ProductCatalogModule, CommonModule],
  controllers: [CalendarAvailabilityController],
  providers: [CalendarAvailabilityService],
  exports: [CalendarAvailabilityService],
})
export class CalendarAvailabilityModule {}
