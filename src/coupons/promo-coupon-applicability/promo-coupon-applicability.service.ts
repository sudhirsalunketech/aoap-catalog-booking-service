import {
  CreatePromoApplicabilityDto,
  ListPromoCouponApplicabilityDto,
  PromoCouponApplicability,
  PromoCouponApplicabilityDataService,
  UpdatePromoCouponApplicabilityDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

/**
 * Catalog-level service for PromoCouponApplicability
 * Thin wrapper around data-layer, adds light validations / auditing user.
 */
@Injectable()
export class PromoCouponApplicabilityService {
  constructor(private readonly dataSvc: PromoCouponApplicabilityDataService) {}

  async create(dto: CreatePromoApplicabilityDto) {
    if (!dto.couponId) throw new BadRequestException('couponId is required');
    if (!dto.scope) throw new BadRequestException('scope is required');

    // For catalog UI we restrict to PRODUCT or ALL (but allow others if needed)
    if (dto.scope !== 'PRODUCT' && dto.scope !== 'ALL') {
      // allow, but warn? for now throw — change policy if needed
      throw new BadRequestException(
        'Only PRODUCT or ALL scope allowed from catalog',
      );
    }

    const created = await this.dataSvc.create(dto, 'catalog-service');
    return created as PromoCouponApplicability;
  }

  /**
   * If query.couponId provided -> returns paginated matching rows (list)
   * else returns generic paginated list
   */
  async list(query: ListPromoCouponApplicabilityDto) {
    // use data-layer list (supports filters)
    return await this.dataSvc.list(query);
  }

  async getById(id: string) {
    const row = await this.dataSvc.getById(id);
    if (!row) throw new NotFoundException('Applicability not found');
    return row as PromoCouponApplicability;
  }

  async update(id: string, dto: UpdatePromoCouponApplicabilityDto) {
    return (await this.dataSvc.update(
      id,
      dto as any,
      'catalog-service',
    )) as PromoCouponApplicability;
  }

  async softDelete(id: string) {
    return this.dataSvc.softDelete(id, 'catalog-service');
  }
}
