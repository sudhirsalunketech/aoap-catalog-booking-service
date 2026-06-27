import {
  ApplyPromoDto,
  CloneCouponDto,
  CouponAnalyticsQueryDto,
  CreateCouponDto,
  CreateCouponWizardDto,
  PromoCoupon,
  UpdateCouponDto,
  UpdateCouponWizardDto,
  ValidatePromoDto,
  CouponStepBasicDetailsDto,
  CouponStepEligibilityRulesDto,
  CouponStepOfferTypeDto,
  CouponStepUsageLimitsDto,
  CouponStep1OfferDto,
  CouponStep2ValidityDto,
  CouponStep3RulesDto,
  CouponStep4ApplicabilityDto,
  CouponStep5SettingsDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PromoCouponsService } from './promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('coupons/promo-coupons')
export class PromoCouponsController {
  private readonly logger = new Logger(PromoCouponsController.name);
  constructor(private readonly promoCouponsService: PromoCouponsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a promo coupon',
    description:
      'Creates a new promo coupon. If `code` is not provided, a unique 8-character alphanumeric code is generated automatically.',
  })
  @ApiBody({ type: CreateCouponDto })
  @ApiResponse({
    status: 201,
    description: 'Coupon created successfully',
    type: PromoCoupon,
  })
  async create(@Body() dto: CreateCouponDto) {
    this.logger.log(`Create request received: ${JSON.stringify(dto)}`);
    const data = await this.promoCouponsService.create(dto);
    return { data };
  }

  @Post('steps/complete')
  @ApiOperation({
    summary: 'Create coupon via all steps in one request',
    description:
      'Creates coupon + validity + rules + applicability in a single transaction.',
  })
  @ApiBody({ type: CreateCouponWizardDto })
  async createCouponFromSteps(@Body() dto: CreateCouponWizardDto) {
    this.logger.log('Create coupon from steps request received');
    const data = await this.promoCouponsService.createCouponFromSteps(dto);
    return { data };
  }

  @Post('steps/basic-details')
  @ApiOperation({
    summary: 'UI Step 1 — Basic Details (create draft)',
    description:
      'Inserts a DRAFT coupon with name, code, and description. Returns couponId for subsequent steps.',
  })
  @ApiBody({ type: CouponStepBasicDetailsDto })
  async createCouponStepBasicDetails(@Body() dto: CouponStepBasicDetailsDto) {
    const data =
      await this.promoCouponsService.createCouponStepBasicDetails(dto);
    return { data };
  }

  @Post('steps/offer')
  @ApiOperation({
    summary: 'Legacy — Coupon Step 1 (offer basics create)',
    description:
      'Creates a DRAFT coupon with type, code, name, value only. Prefer steps/basic-details + offer-type.',
  })
  @ApiBody({ type: CouponStep1OfferDto })
  async createCouponStep1(@Body() dto: CouponStep1OfferDto) {
    const data = await this.promoCouponsService.createCouponStep1(dto);
    return { data };
  }

  @Post('validate')
  @ApiOperation({
    summary: 'Validate promo code against cart context',
    description: 'Preview discount without applying to cart.',
  })
  @ApiBody({ type: ValidatePromoDto })
  async validatePromo(@Body() dto: ValidatePromoDto) {
    const data = await this.promoCouponsService.validatePromo(dto);
    return { data };
  }

  @Post('apply')
  @ApiOperation({
    summary: 'Apply promo code to cart session',
    description: 'Validates and stores promo discount on cart pricing.',
  })
  @ApiBody({ type: ApplyPromoDto })
  async applyPromo(@Body() dto: ApplyPromoDto) {
    const data = await this.promoCouponsService.applyPromo(dto);
    return { data };
  }

  @Get('generate-code')
  @ApiOperation({
    summary: 'Generate preview coupon code',
    description: 'Returns a unique 8-character code for the Generate button.',
  })
  async generateCode() {
    const data = await this.promoCouponsService.generateCode();
    return { data };
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Coupon redemption analytics' })
  async getAnalytics(@Query() query: CouponAnalyticsQueryDto) {
    const data = await this.promoCouponsService.getAnalytics(query);
    return { data };
  }

  @Get('all')
  @ApiOperation({
    summary: 'List all active coupons (no pagination)',
    description: 'Used for dropdowns and selectors.',
  })
  async getAllSimple() {
    const data = await this.promoCouponsService.findAllSimple();
    return { data };
  }

  @Get()
  @ApiOperation({
    summary: 'List promo coupons (search + status + pagination)',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['ALL', 'ACTIVE', 'SCHEDULED', 'EXPIRED'],
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getAll(
    @Query('search') search?: string,
    @Query('status') status: 'ALL' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' = 'ALL',
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.promoCouponsService.findAll(
      { search, status },
      Number(page),
      Number(limit),
    );
  }

  @Get(':id/full')
  @ApiOperation({
    summary: 'Get coupon with nested validity, rules, applicability, stats',
  })
  @ApiParam({ name: 'id', example: '1' })
  async getFull(@Param('id') id: string) {
    const data = await this.promoCouponsService.getFull(id);
    return { data };
  }

  @Get(':id/steps/progress')
  @ApiOperation({
    summary: 'Coupon step progress checklist',
    description:
      'Returns which coupon steps are complete and if ready to publish.',
  })
  @ApiParam({ name: 'id', example: '1' })
  async getCouponProgress(@Param('id') id: string) {
    const data = await this.promoCouponsService.getCouponProgress(id);
    return { data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get coupon by id' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 200, description: 'Coupon', type: PromoCoupon })
  async getOne(@Param('id') id: string) {
    const data = await this.promoCouponsService.getById(id);
    return { data };
  }

  @Post(':id/clone')
  @ApiOperation({ summary: 'Clone an existing coupon as a new draft' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CloneCouponDto })
  async clone(@Param('id') id: string, @Body() dto: CloneCouponDto) {
    const data = await this.promoCouponsService.clone(id, dto);
    return { data };
  }

  @Post(':id/publish')
  @ApiOperation({
    summary: 'UI Step 6 — Publish draft coupon',
    description: 'Validates required fields and sets status to PUBLISHED.',
  })
  @ApiParam({ name: 'id', example: '1' })
  async publish(@Param('id') id: string) {
    const data = await this.promoCouponsService.publish(id);
    return { data };
  }

  @Patch(':id/steps')
  @ApiOperation({
    summary: 'Update coupon via step payload',
    description: 'Updates coupon and related validity, rules, applicability.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponWizardDto })
  async updateCouponFromSteps(
    @Param('id') id: string,
    @Body() dto: UpdateCouponWizardDto,
  ) {
    const data = await this.promoCouponsService.updateCouponFromSteps(id, dto);
    return { data };
  }

  @Patch(':id/steps/basic-details')
  @ApiOperation({ summary: 'UI Step 1 — Basic Details (update draft)' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepBasicDetailsDto })
  async updateCouponStepBasicDetails(
    @Param('id') id: string,
    @Body() dto: CouponStepBasicDetailsDto,
  ) {
    const data = await this.promoCouponsService.updateCouponStepBasicDetails(
      id,
      dto,
    );
    return { data };
  }

  @Patch(':id/steps/offer-type')
  @ApiOperation({ summary: 'UI Step 2 — Offer Type' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepOfferTypeDto })
  async saveCouponStepOfferType(
    @Param('id') id: string,
    @Body() dto: CouponStepOfferTypeDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStepOfferType(
      id,
      dto,
    );
    return { data };
  }

  @Patch(':id/steps/eligibility-rules')
  @ApiOperation({ summary: 'UI Step 4 — Eligibility Rules' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepEligibilityRulesDto })
  async saveCouponStepEligibilityRules(
    @Param('id') id: string,
    @Body() dto: CouponStepEligibilityRulesDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStepEligibilityRules(
      id,
      dto,
    );
    return { data };
  }

  @Patch(':id/steps/usage-limits')
  @ApiOperation({ summary: 'UI Step 5 — Usage Limits' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepUsageLimitsDto })
  async saveCouponStepUsageLimits(
    @Param('id') id: string,
    @Body() dto: CouponStepUsageLimitsDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStepUsageLimits(
      id,
      dto,
    );
    return { data };
  }

  @Patch(':id/steps/offer')
  @ApiOperation({ summary: 'Legacy — Coupon Step 1 (update offer basics)' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep1OfferDto })
  async updateCouponStep1(
    @Param('id') id: string,
    @Body() dto: CouponStep1OfferDto,
  ) {
    const data = await this.promoCouponsService.updateCouponStep1(id, dto);
    return { data };
  }

  @Patch(':id/steps/validity')
  @ApiOperation({ summary: 'Coupon Step 2 — Save validity window' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep2ValidityDto })
  async saveCouponStep2(
    @Param('id') id: string,
    @Body() dto: CouponStep2ValidityDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStep2(id, dto);
    return { data };
  }

  @Patch(':id/steps/rules')
  @ApiOperation({ summary: 'Coupon Step 3 — Save eligibility & limits' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep3RulesDto })
  async saveCouponStep3(
    @Param('id') id: string,
    @Body() dto: CouponStep3RulesDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStep3(id, dto);
    return { data };
  }

  @Patch(':id/steps/applicability')
  @ApiOperation({ summary: 'UI Step 3 — Applicability scope' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep4ApplicabilityDto })
  async saveCouponStep4(
    @Param('id') id: string,
    @Body() dto: CouponStep4ApplicabilityDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStep4(id, dto);
    return { data };
  }

  @Patch(':id/steps/settings')
  @ApiOperation({ summary: 'Coupon Step 5 — Save checkout settings' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep5SettingsDto })
  async saveCouponStep5(
    @Param('id') id: string,
    @Body() dto: CouponStep5SettingsDto,
  ) {
    const data = await this.promoCouponsService.saveCouponStep5(id, dto);
    return { data };
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update promo coupon',
    description: 'Partially updates an existing promo coupon',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponDto })
  @ApiResponse({
    status: 200,
    description: 'Coupon updated successfully',
    type: PromoCoupon,
  })
  async update(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    const data = await this.promoCouponsService.update(id, dto);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete promo coupon',
    description: 'Soft-deletes the promo coupon (is_active = false)',
  })
  @ApiParam({ name: 'id', example: '2' })
  @ApiResponse({
    status: 204,
    description: 'Coupon deleted successfully',
  })
  async delete(@Param('id') id: string) {
    await this.promoCouponsService.remove(id);
  }
}
