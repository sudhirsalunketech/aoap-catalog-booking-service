import {
  ApplyPromoDto,
  CloneCouponDto,
  CouponAnalyticsQueryDto,
  CouponStepBasicDetailsDto,
  CouponStepEligibilityRulesDto,
  CouponStepOfferTypeDto,
  CouponStepUsageLimitsDto,
  CouponStep1OfferDto,
  CouponStep2ValidityDto,
  CouponStep3RulesDto,
  CouponStep4ApplicabilityDto,
  CouponStep5SettingsDto,
  CreateCouponDto,
  CreateCouponWizardDto,
  PromoCoupon,
  PromoCouponDataService,
  PromoCouponValidationService,
  UpdateCouponDto,
  UpdateCouponWizardDto,
  ValidatePromoDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PromoCouponsAdminNotificationService } from './promo-coupons-admin-notification.service';

@Injectable()
export class PromoCouponsService {
  constructor(
    private readonly dataSvc: PromoCouponDataService,
    private readonly validationSvc: PromoCouponValidationService,
    private readonly adminNotificationService: PromoCouponsAdminNotificationService,
  ) {}

  async create(dto: CreateCouponDto) {
    if (dto.value != null && dto.value < 0) {
      throw new BadRequestException('value must be non-negative');
    }
    const created = await this.dataSvc.create(dto, 'catalog-service');
    const full = await this.dataSvc.getFull(created.couponId);
    this.adminNotificationService.notifyCouponChanged('created', full);
    if (full.status === 'PUBLISHED') {
      this.adminNotificationService.notifyCouponChanged('published', full);
    }
    return created as PromoCoupon;
  }

  async createCouponFromSteps(dto: CreateCouponWizardDto) {
    const result = await this.dataSvc.createWizard(dto, 'catalog-service');
    const action = result.status === 'PUBLISHED' ? 'published' : 'created';
    this.adminNotificationService.notifyCouponChanged(action, result);
    return result;
  }

  async createCouponStepBasicDetails(dto: CouponStepBasicDetailsDto) {
    return this.dataSvc.createCouponStepBasicDetails(dto, 'catalog-service');
  }

  async updateCouponStepBasicDetails(
    id: string,
    dto: CouponStepBasicDetailsDto,
  ) {
    return this.dataSvc.updateCouponStepBasicDetails(
      id,
      dto,
      'catalog-service',
    );
  }

  async saveCouponStepOfferType(id: string, dto: CouponStepOfferTypeDto) {
    return this.dataSvc.saveCouponStepOfferType(id, dto, 'catalog-service');
  }

  async saveCouponStepEligibilityRules(
    id: string,
    dto: CouponStepEligibilityRulesDto,
  ) {
    return this.dataSvc.saveCouponStepEligibilityRules(
      id,
      dto,
      'catalog-service',
    );
  }

  async saveCouponStepUsageLimits(id: string, dto: CouponStepUsageLimitsDto) {
    const { notifyAdmin, ...usageDto } = dto;
    const result = await this.dataSvc.saveCouponStepUsageLimits(
      id,
      usageDto,
      'catalog-service',
    );

    if (notifyAdmin) {
      this.adminNotificationService.notifyCouponChanged('created', result);
    }

    return result;
  }

  async createCouponStep1(dto: CouponStep1OfferDto) {
    return this.dataSvc.createCouponStep1Offer(dto, 'catalog-service');
  }

  async updateCouponStep1(id: string, dto: CouponStep1OfferDto) {
    return this.dataSvc.updateCouponStep1Offer(id, dto, 'catalog-service');
  }

  async saveCouponStep2(id: string, dto: CouponStep2ValidityDto) {
    return this.dataSvc.saveCouponStep2Validity(id, dto, 'catalog-service');
  }

  async saveCouponStep3(id: string, dto: CouponStep3RulesDto) {
    return this.dataSvc.saveCouponStep3Rules(id, dto, 'catalog-service');
  }

  async saveCouponStep4(id: string, dto: CouponStep4ApplicabilityDto) {
    return this.dataSvc.saveCouponStep4Applicability(
      id,
      dto,
      'catalog-service',
    );
  }

  async saveCouponStep5(id: string, dto: CouponStep5SettingsDto) {
    return this.dataSvc.saveCouponStep5Settings(id, dto, 'catalog-service');
  }

  async getCouponProgress(id: string) {
    return this.dataSvc.getCouponProgress(id);
  }

  async updateCouponFromSteps(id: string, dto: UpdateCouponWizardDto) {
    return this.dataSvc.updateWizard(id, dto, 'catalog-service');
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

  async findAllSimple() {
    return this.dataSvc.findAllSimple();
  }

  async getById(id: string) {
    const coupon = await this.dataSvc.getById(id);
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon;
  }

  async getFull(id: string) {
    return this.dataSvc.getFull(id);
  }

  async generateCode() {
    return { code: this.dataSvc.previewGeneratedCode() };
  }

  async publish(id: string) {
    const result = await this.dataSvc.publish(id, 'catalog-service');
    this.adminNotificationService.notifyCouponChanged('published', result);
    return result;
  }

  async validatePromo(dto: ValidatePromoDto) {
    return this.validationSvc.validate(dto);
  }

  async applyPromo(dto: ApplyPromoDto) {
    return this.validationSvc.apply(dto);
  }

  async update(id: string, dto: UpdateCouponDto) {
    return this.dataSvc.update(id, dto, 'catalog-service');
  }

  async remove(id: string) {
    return this.dataSvc.softDelete(id);
  }

  async clone(id: string, dto: CloneCouponDto) {
    const result = await this.dataSvc.clone(id, dto, 'catalog-service');
    this.adminNotificationService.notifyCouponChanged('created', result);
    return result;
  }

  async getAnalytics(query: CouponAnalyticsQueryDto) {
    return this.dataSvc.getAnalytics(query);
  }
}
