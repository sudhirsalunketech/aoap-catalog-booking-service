import { BOOKING_SYSTEM_CONFIG_KEYS } from '@/config/config';
import {
  ProductCalendarAvailabilityQueryDto,
  ProductCalendarAvailabilityResponseDto,
  ProductPricingRepo,
  SystemConfigRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

@Injectable()
export class CalendarAvailabilityService {
  private readonly context = CalendarAvailabilityService.name;

  constructor(
    private readonly productPricingRepo: ProductPricingRepo,
    private readonly systemConfigRepo: SystemConfigRepo,
    private readonly logger: WinstonLogger,
  ) {}

  private parseBookingLimitValue(
    raw: string | null | undefined,
  ): number | null {
    if (raw == null) return null;
    const n = Number.parseInt(String(raw).trim(), 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  private async readRequiredNumericBookingConfig(key: string): Promise<number> {
    try {
      const row = await this.systemConfigRepo.findByKey(key);
      const parsed = this.parseBookingLimitValue(row.configValue);
      if (parsed !== null) {
        return parsed;
      }
      this.logger.error(
        'system_config value invalid for booking limit',
        undefined,
        this.context,
        { key, raw: row.configValue },
      );
    } catch (e) {
      if (e instanceof NotFoundException) {
        this.logger.error(
          'system_config key missing or disabled for booking limit',
          undefined,
          this.context,
          { key },
        );
      } else {
        throw e;
      }
    }
    throw new InternalServerErrorException(
      `Booking limit not configured or invalid: ${key}. Set an enabled numeric value in system_config.`,
    );
  }

  private async resolveBookingLimits(): Promise<{
    maxGuests: number;
    maxChildren: number;
    maxPets: number;
  }> {
    const [maxGuests, maxChildren, maxPets] = await Promise.all([
      this.readRequiredNumericBookingConfig(
        BOOKING_SYSTEM_CONFIG_KEYS.maxGuests,
      ),
      this.readRequiredNumericBookingConfig(
        BOOKING_SYSTEM_CONFIG_KEYS.maxChildren,
      ),
      this.readRequiredNumericBookingConfig(BOOKING_SYSTEM_CONFIG_KEYS.maxPets),
    ]);
    return { maxGuests, maxChildren, maxPets };
  }

  private resolveDateRange(query: ProductCalendarAvailabilityQueryDto): {
    startDate: Date;
    endDate: Date;
  } {
    if (query.month) {
      const [yearStr, monthStr] = query.month.split('-');
      const year = Number(yearStr);
      const month = Number(monthStr);
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);
      return { startDate, endDate };
    }

    if (query.startDate && query.endDate) {
      const startDate = new Date(query.startDate);
      const endDate = new Date(query.endDate);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);
      return { startDate, endDate };
    }

    throw new BadRequestException(
      'Provide either month (YYYY-MM) or both startDate and endDate',
    );
  }

  async getProductCalendarAvailability(
    query: ProductCalendarAvailabilityQueryDto,
  ): Promise<ProductCalendarAvailabilityResponseDto> {
    if (!query.productId && !query.productCodeId) {
      throw new BadRequestException(
        'Either productId or productCodeId is required',
      );
    }

    const { maxGuests, maxChildren, maxPets } =
      await this.resolveBookingLimits();
    const maxTotalGuests = maxGuests + maxChildren + maxPets;
    if (query.numberOfGuests > maxTotalGuests) {
      throw new BadRequestException(
        `numberOfGuests cannot exceed ${maxTotalGuests} (maxGuests ${maxGuests} + maxChildren ${maxChildren} + maxPets ${maxPets})`,
      );
    }

    const { startDate, endDate } = this.resolveDateRange(query);

    this.logger.log('Getting product calendar availability', this.context, {
      productId: query.productId,
      productCodeId: query.productCodeId,
      numberOfGuests: query.numberOfGuests,
      startDate,
      endDate,
    });

    return this.productPricingRepo.getProductCalendarAvailability({
      productId: query.productId,
      productCodeId: query.productCodeId,
      numberOfGuests: query.numberOfGuests,
      startDate,
      endDate,
    });
  }
}
