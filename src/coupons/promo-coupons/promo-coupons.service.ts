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

  /**
   * Create coupon (catalog-level validations)
   */
  async create(dto: CreateCouponDto) {
    if (dto.value != null && dto.value < 0) {
      throw new BadRequestException('value must be non-negative');
    }
    const created = await this.dataSvc.create(dto, 'catalog-service');
    return created as PromoCoupon;
  }

  /**
   * List coupons
   */
  async list(query: ListCouponsDto) {
    return this.dataSvc.list(query);
  }

  /**
   * Get single coupon
   */
  async getById(id: number) {
    const coupon = await this.dataSvc.getById(id);
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon as PromoCoupon;
  }

  /**
   * Update (partial)
   */
  async update(id: number, dto: UpdateCouponDto) {
    return (await this.dataSvc.update(
      id,
      dto,
      'catalog-service',
    )) as PromoCoupon;
  }

  /**
   * Soft delete
   */
  async remove(id: number) {
    return this.dataSvc.softDelete(id, 'catalog-service');
  }
}
