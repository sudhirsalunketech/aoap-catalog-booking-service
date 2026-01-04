import {
  CreatePromoRuleDto,
  ListPromoCouponRulesDto,
  PromoCouponRule,
  PromoCouponRulesDataService,
  UpdatePromoCouponRuleDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

@Injectable()
export class PromoCouponRulesService {
  constructor(private readonly dataSvc: PromoCouponRulesDataService) {}

  async create(dto: CreatePromoRuleDto) {
    if (!dto.couponId) {
      throw new BadRequestException('couponId is required');
    }

    if (dto.usageLimit != null && dto.usageLimit < 0) {
      throw new BadRequestException('usageLimit must be >= 0');
    }

    if (dto.perUserLimit != null && dto.perUserLimit < 0) {
      throw new BadRequestException('perUserLimit must be >= 0');
    }

    return (await this.dataSvc.create(
      dto,
      'catalog-service',
    )) as PromoCouponRule;
  }

  async list(query: ListPromoCouponRulesDto) {
    return this.dataSvc.list(query);
  }

  async getById(id: string) {
    const rule = await this.dataSvc.getById(id);
    if (!rule) throw new NotFoundException('Rule not found');
    return rule;
  }

  async update(id: string, dto: UpdatePromoCouponRuleDto) {
    return this.dataSvc.update(id, dto, 'catalog-service');
  }

  async remove(id: string) {
    return this.dataSvc.softDelete(id, 'catalog-service');
  }
}
