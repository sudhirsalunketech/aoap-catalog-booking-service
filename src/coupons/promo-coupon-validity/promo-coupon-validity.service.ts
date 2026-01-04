import {
  CouponValidityFilter,
  CreatePromoCouponValidityDto,
  PromoCouponValidityDataService,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PromoCouponValidityService {
  constructor(private readonly data: PromoCouponValidityDataService) {}

  create(dto: CreatePromoCouponValidityDto) {
    return this.data.create(dto, 'catalog-service');
  }

  findAll(status?: CouponValidityFilter) {
    return this.data.findAll(status);
  }

  findById(id: string) {
    return this.data.findById(id);
  }

  update(id: string, dto: any) {
    return this.data.update(id, dto, 'catalog-service');
  }

  remove(id: string) {
    return this.data.softDelete(id, 'catalog-service');
  }
}
