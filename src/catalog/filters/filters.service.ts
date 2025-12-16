import { FiltersRepo, GetFiltersResponseDto } from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class FiltersService {
  constructor(private readonly filtersRepo: FiltersRepo) {}

  async getFilters(): Promise<GetFiltersResponseDto> {
    // Business Logic: Get all filter data in parallel
    const [
      productCodes,
      pricingCalendars,
      priceMatrices,
      baseRates,
      amenities,
    ] = await Promise.all([
      this.filtersRepo.getActiveProductCodes(),
      this.filtersRepo.getPricingCalendars(),
      this.filtersRepo.getPriceMatrices(),
      this.filtersRepo.getBaseRates(),
      this.filtersRepo.getActiveAmenities(),
    ]);

    // Business Logic: Get product codes array for catalog lookup
    const productCodesArray = productCodes.map((pc) => pc.productCode);

    // Data Layer: Get catalog products that match these product codes
    const catalogProducts =
      await this.filtersRepo.getCatalogProductsByCodes(productCodesArray);

    // Business Logic: Create a map of productCode -> catalog name for quick lookup
    const catalogNameMap = new Map(
      catalogProducts.map((cp) => [cp.productCode, cp.name]),
    );

    // Business Logic: Combine product codes with catalog names
    const typesOfStay = productCodes.map((pc) => ({
      productCodeId: pc.productCodeId,
      productCode: pc.productCode,
      name: pc.name,
      productCatalogName: catalogNameMap.get(pc.productCode) || null,
    }));

    // Business Logic: Calculate price range from all pricing data
    const allPrices: number[] = [];
    let currency = 'USD';

    pricingCalendars.forEach((pc) => {
      if (pc.price) {
        allPrices.push(pc.price);
        if (!currency || currency === 'USD')
          currency = pc.currencyCode || 'USD';
      }
    });

    priceMatrices.forEach((pm) => {
      if (pm.minPrice) allPrices.push(pm.minPrice);
      if (pm.maxPrice) allPrices.push(pm.maxPrice);
      if (!currency || currency === 'USD') currency = pm.currencyCode || 'USD';
    });

    baseRates.forEach((br) => {
      if (br.defaultMinRate) allPrices.push(br.defaultMinRate);
      if (br.defaultMaxRate) allPrices.push(br.defaultMaxRate);
      if (!currency || currency === 'USD') currency = br.currencyCode || 'USD';
    });

    const priceRange = {
      minPrice: allPrices.length > 0 ? Math.min(...allPrices) : 0,
      maxPrice: allPrices.length > 0 ? Math.max(...allPrices) : 10000,
      currency: currency || 'USD',
    };

    // Business Logic: Map amenities to response format
    const amenityOptions = amenities.map((amenity) => ({
      amenityId: amenity.amenityId,
      code: amenity.code,
      name: amenity.name,
      description: amenity.description || undefined,
    }));

    return {
      typesOfStay,
      priceRange,
      amenities: amenityOptions,
    };
  }
}
