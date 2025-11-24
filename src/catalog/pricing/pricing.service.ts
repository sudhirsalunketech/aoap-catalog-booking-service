import {
  GetBulkProductPricingDto,
  GetBulkProductPricingResponseDto,
  GetProductPricingDto,
  PricingSource,
  ProductPricingRepo,
  ProductPricingResponseDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

enum DayType {
  WEEKDAY = 'WEEKDAY',
  WEEKEND = 'WEEKEND',
}

@Injectable()
export class PricingService {
  constructor(private readonly productPricingRepo: ProductPricingRepo) {}

  async getProductPricing(
    dto: GetProductPricingDto,
  ): Promise<ProductPricingResponseDto[]> {
    const { productCodes, startDate, endDate } = dto;

    // Business Logic: Validate date range
    if (endDate < startDate) {
      throw new BadRequestException('endDate cannot be earlier than startDate');
    }

    // Data Layer: Get product codes
    const products =
      await this.productPricingRepo.findProductCodesByCode(productCodes);

    if (products.length === 0) {
      throw new NotFoundException('No active products found for given codes');
    }

    // Create product code map
    const productMap = new Map(
      products.map((p) => [p.productCode, p.productCodeId]),
    );

    // Business Logic: Generate date range
    const dates = this.generateDateRange(startDate, endDate);

    // Get pricing for each product-date combination
    const results: ProductPricingResponseDto[] = [];

    for (const productCode of productCodes) {
      const productCodeId = productMap.get(productCode);

      if (!productCodeId) {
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

      for (const date of dates) {
        // Business Logic: Apply waterfall pricing
        const pricing = await this.getPricingForDate(productCodeId, date);
        results.push({
          productCode,
          date: date.toISOString().split('T')[0],
          ...pricing,
        });
      }
    }

    return results;
  }

  async getBulkProductPricing(
    dto: GetBulkProductPricingDto,
  ): Promise<GetBulkProductPricingResponseDto> {
    const { startDate, endDate, page = 1, limit } = dto;

    // Business Logic: Validate date range
    if (endDate < startDate) {
      throw new BadRequestException('endDate cannot be earlier than startDate');
    }

    // Data Layer: Get bulk product pricing
    const result = await this.productPricingRepo.getBulkProductPricing(
      startDate,
      endDate,
      page,
      limit,
    );

    return result;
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
  ): Promise<{
    minPrice: number | null;
    maxPrice: number | null;
    currencyCode: string;
    source: PricingSource;
  }> {
    // 1. Check Override Rate (highest priority)
    const overrideRate = await this.productPricingRepo.getOverrideRateForDate(
      productCodeId,
      date,
    );

    if (overrideRate) {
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
      return {
        minPrice: pricingCalendar.price,
        maxPrice: pricingCalendar.price,
        currencyCode: pricingCalendar.currencyCode,
        source: PricingSource.PRICING_CALENDAR,
      };
    }

    // 3. Check Price Matrix (with day type calculation)
    const dayType = this.getDayType(date);
    const priceMatrix = await this.productPricingRepo.getPriceMatrixForDate(
      productCodeId,
      date,
      dayType,
    );

    if (priceMatrix) {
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
      return {
        minPrice: baseRate.defaultMinRate,
        maxPrice: baseRate.defaultMaxRate,
        currencyCode: baseRate.currencyCode,
        source: PricingSource.BASE_RATE,
      };
    }

    // 5. No price found
    return {
      minPrice: null,
      maxPrice: null,
      currencyCode: 'USD',
      source: PricingSource.NO_PRICE_FOUND,
    };
  }

  /**
   * Business Logic: Calculate day type from date
   */
  private getDayType(date: Date): DayType {
    const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday
    return dayOfWeek === 0 || dayOfWeek === 6
      ? DayType.WEEKEND
      : DayType.WEEKDAY;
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
