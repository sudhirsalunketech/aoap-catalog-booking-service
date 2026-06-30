import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import {
  EventsModule as DataEventsModule,
  ExportModule,
  S3Module,
} from '@aoap/aoap-data-layer';

@Module({
  imports: [DataEventsModule, S3Module, ExportModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
