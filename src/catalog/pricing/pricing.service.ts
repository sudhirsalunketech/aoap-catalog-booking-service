import { BOOKING_SYSTEM_CONFIG_KEYS } from '@/config/config';
import {
  BulkProductPricingQueryDto,
  GetBulkProductPricingResponseDto,
  GetDetailedBulkProductPricingDto,
  GetDetailedBulkProductPricingResponseDto,
  GetProductPricingDto,
  normalizeDate,
  PricingSource,
  loadPricingWeekendConfig,
  ProductPricingRepo,
  ProductPricingResponseDto,
  resolvePricingDayTypeFromConfig,
  type PricingWeekendConfig,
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
export class PricingService {
  private readonly context = PricingService.name;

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

  async getProductPricing(
    dto: GetProductPricingDto,
  ): Promise<ProductPricingResponseDto[]> {
    this.logger.log('Getting product pricing', this.context, {
      productCodes: dto.productCodes,
      startDate: dto.startDate,
      endDate: dto.endDate,
    });

    try {
      const { productCodes, startDate, endDate } = dto;

      // Business Logic: Validate date range
      if (endDate < startDate) {
        this.logger.warn('Invalid date range provided', this.context, {
          startDate,
          endDate,
        });
        throw new BadRequestException(
          'endDate cannot be earlier than startDate',
        );
      }

      // Data Layer: Get product codes
      this.logger.log('Fetching product codes from repository', this.context, {
        productCodes,
      });
      const products =
        await this.productPricingRepo.findProductCodesByCode(productCodes);

      if (products.length === 0) {
        this.logger.warn('No active products found', this.context, {
          productCodes,
        });
        throw new NotFoundException('No active products found for given codes');
      }

      this.logger.log('Product codes found', this.context, {
        productCodesCount: products.length,
        productCodes: products.map((p) => p.productCode),
      });

      // Create product code map
      const productMap = new Map(
        products.map((p) => [p.productCode, p.productCodeId]),
      );

      // Business Logic: Generate date range
      const dates = this.generateDateRange(startDate, endDate);
      this.logger.log('Date range generated', this.context, {
        dateCount: dates.length,
        startDate: dates[0]?.toISOString().split('T')[0],
        endDate: dates[dates.length - 1]?.toISOString().split('T')[0],
      });

      // Get pricing for each product-date combination
      const results: ProductPricingResponseDto[] = [];
      const weekendConfig = await loadPricingWeekendConfig(
        this.systemConfigRepo,
        {
          startDay: process.env.PRICING_WEEKEND_START_DAY,
          dayCount: process.env.PRICING_WEEKEND_DAY_COUNT,
        },
      );

      for (const productCode of productCodes) {
        const productCodeId = productMap.get(productCode);

        if (!productCodeId) {
          this.logger.warn('Product code not found in map', this.context, {
            productCode,
          });
          // Product not found, add NO_PRICE_FOUND for all dates
          for (const date of dates) {
            results.push({
              productCode,
              date: date.toISOString().split('T')[0],
              minPrice: null,
              maxPrice: null,
              currencyCode: 'USD',
              source: PricingSource.NO_PRICE_FOUND,
            });
          }
          continue;
        }

        this.logger.log('Processing pricing for product', this.context, {
          productCode,
          productCodeId,
          dateCount: dates.length,
        });

        for (const date of dates) {
          // Business Logic: Apply waterfall pricing
          const pricing = await this.getPricingForDate(
            productCodeId,
            date,
            weekendConfig,
          );
          results.push({
            productCode,
            date: date.toISOString().split('T')[0],
            ...pricing,
          });
        }
      }

      this.logger.log('Product pricing retrieved successfully', this.context, {
        resultsCount: results.length,
        productCodesCount: productCodes.length,
        dateCount: dates.length,
      });

      return results;
    } catch (error) {
      this.logger.error(
        'Failed to get product pricing',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { dto },
      );
      throw error;
    }
  }

  async getBulkProductPricing(
    queryDto: BulkProductPricingQueryDto,
  ): Promise<GetBulkProductPricingResponseDto> {
    const {
      startDate,
      endDate,
      numberOfGuests,
      page = 1,
      limit = 10,
      productCodes: productCodesArray,
      amenityIds: amenityIdsArray,
      minPrice,
      maxPrice,
      noOfBedrooms,
      noOfBeds,
      noOfBathrooms,
      cabinViews,
      adult,
      child,
      pet,
    } = queryDto;

    this.logger.log('Getting bulk product pricing', this.context, {
      startDate,
      endDate,
      numberOfGuests,
      page,
      limit,
      productCodes: productCodesArray,
      minPrice,
      maxPrice,
      amenityIds: amenityIdsArray,
      noOfBedrooms,
      noOfBeds,
      noOfBathrooms,
      cabinViews: cabinViews?.length,
      adult,
      child,
      pet,
    });

    const limits = await this.resolveBookingLimits();

    // With adult/child/pet: enforce per-attribute caps and ensure adult+child does not exceed numberOfGuests.
    const hasAttribute =
      adult !== undefined || child !== undefined || pet !== undefined;
    let guestCountForSearch = numberOfGuests;
    if (hasAttribute) {
      const a = adult ?? 0;
      const c = child ?? 0;
      const p = pet ?? 0;
      const maxNumberOfGuestsAllowed = limits.maxGuests + c + p;
      if (a === 0 && (c > 0 || p > 0)) {
        throw new BadRequestException('At least one adult is required.');
      }
      const partyGuests = a + c;
      if (partyGuests < 1) {
        throw new BadRequestException(
          'When using guest breakdown (adult/child/pet), specify at least one adult or child.',
        );
      }
      if (partyGuests > numberOfGuests) {
        throw new BadRequestException(
          `Total guests (adult + child = ${partyGuests}) cannot exceed numberOfGuests (${numberOfGuests}).`,
        );
      }
      if (a > limits.maxGuests) {
        throw new BadRequestException(
          `attribute.adult cannot exceed ${limits.maxGuests} (BUSINESS.BOOKING.MAX_GUESTS). Got ${a}.`,
        );
      }
      if (c > limits.maxChildren) {
        throw new BadRequestException(
          `attribute.child cannot exceed ${limits.maxChildren} (BUSINESS.BOOKING.MAX_CHILDREN). Got ${c}.`,
        );
      }
      if (p > limits.maxPets) {
        throw new BadRequestException(
          `attribute.pet cannot exceed ${limits.maxPets} (BUSINESS.BOOKING.MAX_PETS). Got ${p}.`,
        );
      }
      if (numberOfGuests > maxNumberOfGuestsAllowed) {
        throw new BadRequestException(
          `numberOfGuests cannot exceed ${limits.maxGuests} + child (${c}) + pet (${p}) = ${maxNumberOfGuestsAllowed}.`,
        );
      }
      guestCountForSearch = partyGuests;
    }

    try {
      if (
        !hasAttribute &&
        guestCountForSearch >
          limits.maxGuests + limits.maxChildren + limits.maxPets
      ) {
        const maxTotalGuests =
          limits.maxGuests + limits.maxChildren + limits.maxPets;
        this.logger.warn('Number of guests exceeds maximum', this.context, {
          numberOfGuests: guestCountForSearch,
          maxGuests: limits.maxGuests,
          maxChildren: limits.maxChildren,
          maxPets: limits.maxPets,
          maxTotalGuests,
        });
        throw new BadRequestException(
          `numberOfGuests cannot exceed ${maxTotalGuests} (maxGuests ${limits.maxGuests} + maxChildren ${limits.maxChildren} + maxPets ${limits.maxPets})`,
        );
      }

      // Business Logic: Validate date range
      const currentDate = normalizeDate(new Date()); // Set to start of day for comparison

      const startDateOnly = normalizeDate(new Date(startDate));

      if (startDateOnly < currentDate) {
        this.logger.warn('Start date is in the past', this.context, {
          startDate,
          currentDate: currentDate.toISOString(),
        });
        throw new BadRequestException(
          'startDate cannot be earlier than the current date',
        );
      }

      if (endDate < startDate) {
        this.logger.warn('Invalid date range', this.context, {
          startDate,
          endDate,
        });
        throw new BadRequestException(
          'endDate cannot be earlier than startDate',
        );
      }

      const maxEndDateFromStart = new Date(startDateOnly);
      maxEndDateFromStart.setFullYear(maxEndDateFromStart.getFullYear() + 2);
      const endDateOnly = normalizeDate(new Date(endDate));
      if (endDateOnly > maxEndDateFromStart) {
        throw new BadRequestException(
          'End date cannot be more than 2 years from start date.',
        );
      }

      // Data Layer: Get bulk product pricing with filters
      this.logger.log(
        'Fetching bulk product pricing from repository',
        this.context,
      );
      const result = await this.productPricingRepo.getBulkProductPricing(
        startDate,
        endDate,
        guestCountForSearch,
        page,
        limit,
        productCodesArray,
        minPrice,
        maxPrice,
        amenityIdsArray,
        noOfBedrooms,
        noOfBeds,
        noOfBathrooms,
        cabinViews,
        adult,
        child,
        pet,
      );

      this.logger.log(
        'Bulk product pricing retrieved successfully',
        this.context,
        {
          dataCount: result.data.length,
          total: result.total,
          page: result.page,
          limit: result.limit,
        },
      );

      return result;
    } catch (error) {
      this.logger.error(
        'Failed to get bulk product pricing',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { queryDto },
      );
      throw error;
    }
  }

  async getDetailedBulkProductPricing(
    dto: GetDetailedBulkProductPricingDto,
  ): Promise<GetDetailedBulkProductPricingResponseDto> {
    this.logger.log('Getting detailed bulk product pricing', this.context, {
      startDate: dto.startDate,
      endDate: dto.endDate,
      numberOfGuests: dto.numberOfGuests,
      productCodeId: dto.productCodeId,
    });

    try {
      const { startDate, endDate, numberOfGuests, productCodeId } = dto;

      const { maxGuests, maxChildren, maxPets } =
        await this.resolveBookingLimits();
      const maxTotalGuests = maxGuests + maxChildren + maxPets;
      if (numberOfGuests > maxTotalGuests) {
        this.logger.warn('Number of guests exceeds maximum', this.context, {
          numberOfGuests,
          maxGuests,
          maxChildren,
          maxPets,
          maxTotalGuests,
        });
        throw new BadRequestException(
          `numberOfGuests cannot exceed ${maxTotalGuests} (maxGuests ${maxGuests} + maxChildren ${maxChildren} + maxPets ${maxPets})`,
        );
      }

      // Business Logic: Validate date range
      const currentDate = new Date();
      currentDate.setHours(0, 0, 0, 0); // Set to start of day for comparison

      const startDateOnly = new Date(startDate);
      startDateOnly.setHours(0, 0, 0, 0);

      // if (startDateOnly < currentDate) {
      //   throw new BadRequestException(
      //     'startDate cannot be earlier than the current date',
      //   );
      // }

      if (endDate < startDate) {
        this.logger.warn('Invalid date range', this.context, {
          startDate,
          endDate,
        });
        throw new BadRequestException(
          'endDate cannot be earlier than startDate',
        );
      }

      // Data Layer: Get detailed bulk product pricing
      this.logger.log(
        'Fetching detailed bulk product pricing from repository',
        this.context,
      );
      const result =
        await this.productPricingRepo.getDetailedBulkProductPricing(
          startDate,
          endDate,
          numberOfGuests,
          productCodeId,
        );

      this.logger.log(
        'Detailed bulk product pricing retrieved successfully',
        this.context,
        {
          dataCount: result.data.length,
          productCodeId,
        },
      );

      return result;
    } catch (error) {
      this.logger.error(
        'Failed to get detailed bulk product pricing',
        error instanceof Error ? error.stack : String(error),
        this.context,
        { dto },
      );
      throw error;
    }
  }

  /**
   * Business Logic: Waterfall pricing priority
   * 1. Override Rate (highest priority)
   * 2. Pricing Calendar
   * 3. Price Matrix
   * 4. Base Rate
   * 5. No Price Found (fallback)
   */
  private async getPricingForDate(
    productCodeId: number,
    date: Date,
    weekendConfig: PricingWeekendConfig,
  ): Promise<{
    minPrice: number | null;
    maxPrice: number | null;
    currencyCode: string;
    source: PricingSource;
  }> {
    this.logger.debug?.('Getting pricing for date', this.context, {
      productCodeId,
      date: date.toISOString().split('T')[0],
    });

    // 1. Check Override Rate (highest priority)
    const overrideRate = await this.productPricingRepo.getOverrideRateForDate(
      productCodeId,
      date,
    );

    if (overrideRate) {
      this.logger.debug?.('Override rate found', this.context, {
        productCodeId,
        date: date.toISOString().split('T')[0],
        price: overrideRate.discountValue,
      });
      return {
        minPrice: overrideRate.discountValue,
        maxPrice: overrideRate.discountValue,
        currencyCode: 'USD',
        source: PricingSource.OVERRIDE_RATE,
      };
    }

    // 2. Check Pricing Calendar
    const pricingCalendar =
      await this.productPricingRepo.getPricingCalendarForDate(
        productCodeId,
        date,
      );

    if (pricingCalendar) {
      this.logger.debug?.('Pricing calendar found', this.context, {
        productCodeId,
        date: date.toISOString().split('T')[0],
        price: pricingCalendar.price,
        currencyCode: pricingCalendar.currencyCode,
      });
      return {
        minPrice: pricingCalendar.price,
        maxPrice: pricingCalendar.price,
        currencyCode: pricingCalendar.currencyCode,
        source: PricingSource.PRICING_CALENDAR,
      };
    }

    // 3. Check Price Matrix (with day type calculation)
    const dayType = resolvePricingDayTypeFromConfig(date, weekendConfig);
    const priceMatrix = await this.productPricingRepo.getPriceMatrixForDate(
      productCodeId,
      date,
      dayType,
    );

    if (priceMatrix) {
      this.logger.debug?.('Price matrix found', this.context, {
        productCodeId,
        date: date.toISOString().split('T')[0],
        dayType,
        minPrice: priceMatrix.minPrice,
        maxPrice: priceMatrix.maxPrice,
        currencyCode: priceMatrix.currencyCode,
      });
      return {
        minPrice: priceMatrix.minPrice,
        maxPrice: priceMatrix.maxPrice,
        currencyCode: priceMatrix.currencyCode,
        source: PricingSource.PRICE_MATRIX,
      };
    }

    // 4. Check Base Rate
    const baseRate = await this.productPricingRepo.getBaseRateForDate(
      productCodeId,
      date,
    );

    if (baseRate) {
      this.logger.debug?.('Base rate found', this.context, {
        productCodeId,
        date: date.toISOString().split('T')[0],
        minPrice: baseRate.defaultMinRate,
        maxPrice: baseRate.defaultMaxRate,
        currencyCode: baseRate.currencyCode,
      });
      return {
        minPrice: baseRate.defaultMinRate,
        maxPrice: baseRate.defaultMaxRate,
        currencyCode: baseRate.currencyCode,
        source: PricingSource.BASE_RATE,
      };
    }

    // 5. No price found
    this.logger.debug?.('No price found', this.context, {
      productCodeId,
      date: date.toISOString().split('T')[0],
    });
    return {
      minPrice: null,
      maxPrice: null,
      currencyCode: 'USD',
      source: PricingSource.NO_PRICE_FOUND,
    };
  }

  /**
   * Business Logic: Generate array of dates between start and end
   */
  private generateDateRange(startDate: Date, endDate: Date): Date[] {
    const dates: Date[] = [];
    const currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      dates.push(new Date(currentDate));
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return dates;
  }
}
