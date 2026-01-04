import {
  CreateRedemptionDto,
  PromoRedemptionsDataService,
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
}
