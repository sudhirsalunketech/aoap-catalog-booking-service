import {
  ApplyPromoDto,
  CloneCouponDto,
  CouponAnalyticsQueryDto,
  CreateCouponDto,
  CreateCouponWizardDto,
  PromoCoupon,
  PromoCouponDataService,
  PromoCouponValidationService,
  UpdateCouponDto,
  UpdateCouponWizardDto,
  ValidatePromoDto,
  WizardStep1OfferDto,
  WizardStep2ValidityDto,
  WizardStep3RulesDto,
  WizardStep4ApplicabilityDto,
  WizardStep5SettingsDto,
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

  async createWizard(dto: CreateCouponWizardDto) {
    const result = await this.dataSvc.createWizard(dto, 'catalog-service');
    const action = result.status === 'PUBLISHED' ? 'published' : 'created';
    this.adminNotificationService.notifyCouponChanged(action, result);
    return result;
  }

  async createWizardStep1(dto: WizardStep1OfferDto) {
    const result = await this.dataSvc.createWizardStep1Offer(
      dto,
      'catalog-service',
    );
    this.adminNotificationService.notifyCouponChanged('created', result);
    return result;
  }

  async updateWizardStep1(id: string, dto: WizardStep1OfferDto) {
    return this.dataSvc.updateWizardStep1Offer(id, dto, 'catalog-service');
  }

  async saveWizardStep2(id: string, dto: WizardStep2ValidityDto) {
    return this.dataSvc.saveWizardStep2Validity(id, dto, 'catalog-service');
  }

  async saveWizardStep3(id: string, dto: WizardStep3RulesDto) {
    return this.dataSvc.saveWizardStep3Rules(id, dto, 'catalog-service');
  }

  async saveWizardStep4(id: string, dto: WizardStep4ApplicabilityDto) {
    return this.dataSvc.saveWizardStep4Applicability(
      id,
      dto,
      'catalog-service',
    );
  }

  async saveWizardStep5(id: string, dto: WizardStep5SettingsDto) {
    return this.dataSvc.saveWizardStep5Settings(id, dto, 'catalog-service');
  }

  async getWizardProgress(id: string) {
    return this.dataSvc.getWizardProgress(id);
  }

  async updateWizard(id: string, dto: UpdateCouponWizardDto) {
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
