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

  async findAll(
    filters: {
      search?: string;
      status: 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED';
    },
    page: number,
    limit: number,
  ) {
    return this.dataSvc.findAllWithStatus(
      filters.status,
      page,
      limit,
      filters.search,
    );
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
