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
  ExportRepo,
  ExportRequestDto,
  FilterPromoCouponsDto,
  PrepareExportOptions,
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
    private readonly exportService: ExportRepo,
  ) {}

  async create(dto: CreateCouponDto, actorStaffId = 'system') {
    if (dto.value != null && dto.value < 0) {
      throw new BadRequestException('value must be non-negative');
    }
    const created = await this.dataSvc.create(dto, actorStaffId);
    const full = await this.dataSvc.getFull(created.couponId);
    const action = full.status === 'PUBLISHED' ? 'published' : 'created';
    this.adminNotificationService.notifyCouponChanged(
      action,
      full,
      actorStaffId,
    );
    return created as PromoCoupon;
  }

  async createCouponFromSteps(
    dto: CreateCouponWizardDto,
    actorStaffId = 'system',
  ) {
    const result = await this.dataSvc.createWizard(dto, actorStaffId);
    const action = result.status === 'PUBLISHED' ? 'published' : 'created';
    this.adminNotificationService.notifyCouponChanged(
      action,
      result,
      actorStaffId,
    );
    return result;
  }

  async createCouponStepBasicDetails(
    dto: CouponStepBasicDetailsDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.createCouponStepBasicDetails(dto, actorStaffId);
  }

  async updateCouponStepBasicDetails(
    id: string,
    dto: CouponStepBasicDetailsDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.updateCouponStepBasicDetails(id, dto, actorStaffId);
  }

  async saveCouponStepOfferType(
    id: string,
    dto: CouponStepOfferTypeDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStepOfferType(id, dto, actorStaffId);
  }

  async saveCouponStepEligibilityRules(
    id: string,
    dto: CouponStepEligibilityRulesDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStepEligibilityRules(id, dto, actorStaffId);
  }

  async saveCouponStepUsageLimits(
    id: string,
    dto: CouponStepUsageLimitsDto,
    actorStaffId = 'system',
  ) {
    const { notifyAdmin, ...usageDto } = dto;
    const result = await this.dataSvc.saveCouponStepUsageLimits(
      id,
      usageDto,
      actorStaffId,
    );

    if (notifyAdmin) {
      this.adminNotificationService.notifyCouponChanged(
        'updated',
        result,
        actorStaffId,
      );
    }

    return result;
  }

  async createCouponStep1(dto: CouponStep1OfferDto, actorStaffId = 'system') {
    return this.dataSvc.createCouponStep1Offer(dto, actorStaffId);
  }

  async updateCouponStep1(
    id: string,
    dto: CouponStep1OfferDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.updateCouponStep1Offer(id, dto, actorStaffId);
  }

  async saveCouponStep2(
    id: string,
    dto: CouponStep2ValidityDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStep2Validity(id, dto, actorStaffId);
  }

  async saveCouponStep3(
    id: string,
    dto: CouponStep3RulesDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStep3Rules(id, dto, actorStaffId);
  }

  async saveCouponStep4(
    id: string,
    dto: CouponStep4ApplicabilityDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStep4Applicability(id, dto, actorStaffId);
  }

  async saveCouponStep5(
    id: string,
    dto: CouponStep5SettingsDto,
    actorStaffId = 'system',
  ) {
    return this.dataSvc.saveCouponStep5Settings(id, dto, actorStaffId);
  }

  async getCouponProgress(id: string) {
    return this.dataSvc.getCouponProgress(id);
  }

  async updateCouponFromSteps(
    id: string,
    dto: UpdateCouponWizardDto,
    actorStaffId = 'system',
  ) {
    const result = await this.dataSvc.updateWizard(id, dto, actorStaffId);
    this.adminNotificationService.notifyCouponChanged(
      'updated',
      result,
      actorStaffId,
    );
    return result;
  }

  async getOfferTypeOptions() {
    return this.dataSvc.getOfferTypeOptions();
  }

  async findAll(query: FilterPromoCouponsDto) {
    return this.dataSvc.findWithFilters(query);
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

  async publish(id: string, actorStaffId = 'system') {
    const result = await this.dataSvc.publish(id, actorStaffId);
    this.adminNotificationService.notifyCouponChanged(
      'published',
      result,
      actorStaffId,
    );
    return result;
  }

  async validatePromo(dto: ValidatePromoDto) {
    return this.validationSvc.validate(dto);
  }

  async applyPromo(dto: ApplyPromoDto) {
    return this.validationSvc.apply(dto);
  }

  async update(id: string, dto: UpdateCouponDto, actorStaffId = 'system') {
    const updated = await this.dataSvc.update(id, dto, actorStaffId);
    const full = await this.dataSvc.getFull(id);
    this.adminNotificationService.notifyCouponChanged(
      'updated',
      full,
      actorStaffId,
    );
    return updated;
  }

  async remove(id: string, actorStaffId = 'system') {
    const full = await this.dataSvc.getFull(id);
    await this.dataSvc.softDelete(id, actorStaffId);
    this.adminNotificationService.notifyCouponChanged(
      'deleted',
      full,
      actorStaffId,
    );
  }

  async clone(id: string, dto: CloneCouponDto, actorStaffId = 'system') {
    const result = await this.dataSvc.clone(id, dto, actorStaffId);
    this.adminNotificationService.notifyCouponChanged(
      'created',
      result,
      actorStaffId,
    );
    return result;
  }

  async getAnalytics(query: CouponAnalyticsQueryDto) {
    return this.dataSvc.getAnalytics(query);
  }

  public getPromoCouponsExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'promo_coupons_export',
      title: 'Promo Coupons Export Report',
    };
  }

  private mapPromoCouponsForExport(
    data: Awaited<
      ReturnType<PromoCouponDataService['findWithFilters']>
    >['data'],
  ) {
    return data.map((row) => {
      const {
        couponId,
        couponName,
        code,
        type,
        value,
        displayStatus,
        redemptionCount,
        isActive,
        isStackable,
        autoApplyAtCheckout,
        createdAt,
        updatedAt,
      } = row;
      const startDate = (row as { startDate?: string | null }).startDate;
      const endDate = (row as { endDate?: string | null }).endDate;

      return {
        couponId,
        couponName,
        code,
        type,
        value,
        displayStatus,
        startDate,
        endDate,
        redemptionCount,
        isActive,
        isStackable,
        autoApplyAtCheckout,
        createdAt,
        updatedAt,
      };
    });
  }

  async export(query: FilterPromoCouponsDto, body: ExportRequestDto) {
    const opts = this.getPromoCouponsExportProfile();

    return this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      fetchFn: async () => {
        const { data } = await this.dataSvc.findWithFilters(query);
        return this.mapPromoCouponsForExport(data);
      },
    });
  }
}
