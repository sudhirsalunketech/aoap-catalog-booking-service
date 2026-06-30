import {
  EventsRepo,
  ExportRepo,
  ExportRequestDto,
  FindEventMasterDto,
  PrepareExportOptions,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class EventsService {
  private readonly context = EventsService.name;

  constructor(
    private readonly eventsRepo: EventsRepo,
    private readonly exportService: ExportRepo,
    private readonly logger: WinstonLogger,
  ) {}

  public getEventsExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      pdfIncludeOnly: [
        'eventCode',
        'title',
        'eventTypeName',
        'promoter',
        'location',
        'startDate',
        'endDate',
        'isActive',
        'isPublished',
      ],
      filePrefix: 'events_export',
      title: 'Events Export Report',
    };
  }

  async export(query: FindEventMasterDto, body: ExportRequestDto) {
    this.logger.log('Exporting events...', this.context, { query, body });

    const opts = this.getEventsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: async () => {
        const { data } = await this.eventsRepo.findAllEvents({
          ...query,
          page: 1,
          limit: undefined,
        });

        return data.map((event) => {
          const { eventType, images, additionalInfo, ...fields } = event;
          return {
            ...fields,
            eventTypeName: eventType?.typeName ?? '',
            eventTypeCode: eventType?.typeCode ?? '',
          };
        });
      },
    });

    this.logger.log('Exported events successfully', this.context, {
      filename: payload.filename,
    });

    return payload;
  }
}
