import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsModule as DataEventsModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [DataEventsModule],
  controllers: [EventsController],
})
export class EventsModule {}
