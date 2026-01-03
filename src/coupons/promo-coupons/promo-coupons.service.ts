import {
  CreateCouponDto,
  ListCouponsDto,
  PromoCoupon,
  PromoCouponDataService,
  UpdateCouponDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

@Injectable()
export class PromoCouponsService {
  constructor(private readonly dataSvc: PromoCouponDataService) {}

  async create(dto: CreateCouponDto) {
    if (dto.value != null && dto.value < 0) {
      throw new BadRequestException('value must be non-negative');
    }
    const created = await this.dataSvc.create(dto, 'catalog-service');
    return created as PromoCoupon;
  }

  async list(query: ListCouponsDto) {
    return this.dataSvc.list(query);
  }

  async findAll(
    status: 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' = 'ALL',
    page = 1,
    limit = 10,
  ) {
    return this.dataSvc.findAllWithStatus(status, page, limit);
  }

  async getById(id: string) {
    const coupon = await this.dataSvc.getById(id);
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon;
  }

  async update(id: string, dto: UpdateCouponDto) {
    return this.dataSvc.update(id, dto, 'catalog-service');
  }

  async remove(id: string) {
    return this.dataSvc.softDelete(id);
  }
}
