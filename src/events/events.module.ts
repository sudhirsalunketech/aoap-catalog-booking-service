import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import {
  EventsModule as DataEventsModule,
  S3Module,
} from '@aoap/aoap-data-layer';

@Module({
  imports: [DataEventsModule, S3Module],
  controllers: [EventsController],
})
export class EventsModule {}
