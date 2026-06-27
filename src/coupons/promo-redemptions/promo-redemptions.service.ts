import {
  CreateRedemptionDto,
  PromoRedemptionsDataService,
  ReverseRedemptionDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PromoRedemptionsService {
  constructor(private readonly dataSvc: PromoRedemptionsDataService) {}

  create(dto: CreateRedemptionDto) {
    return this.dataSvc.create(dto, 'catalog-service');
  }

  list(query: any) {
    return this.dataSvc.list(query);
  }

  getById(id: string) {
    return this.dataSvc.getById(id);
  }

  reverse(id: string, dto: ReverseRedemptionDto) {
    return this.dataSvc.reverse(id, dto, 'catalog-service');
  }

  remove(id: string) {
    return this.dataSvc.softDelete(id, 'catalog-service');
  }

  getAnalytics(query: any) {
    return this.dataSvc.getAnalytics(query);
  }
}
