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
  WizardStep1OfferDto,
  WizardStep2ValidityDto,
  WizardStep3RulesDto,
  WizardStep4ApplicabilityDto,
  WizardStep5SettingsDto,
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

  @Post('wizard')
  @ApiOperation({
    summary: 'Create coupon via 6-step wizard',
    description:
      'Creates coupon + validity + rules + applicability in a single transaction.',
  })
  @ApiBody({ type: CreateCouponWizardDto })
  async createWizard(@Body() dto: CreateCouponWizardDto) {
    this.logger.log('Create wizard request received');
    const data = await this.promoCouponsService.createWizard(dto);
    return { data };
  }

  @Post('wizard/steps/offer')
  @ApiOperation({
    summary: 'Wizard Step 1 — Create draft (offer basics)',
    description:
      'Creates a DRAFT coupon with type, code, name, value only. Continue with steps 2–5.',
  })
  @ApiBody({ type: WizardStep1OfferDto })
  async createWizardStep1(@Body() dto: WizardStep1OfferDto) {
    const data = await this.promoCouponsService.createWizardStep1(dto);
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

  @Get(':id/wizard/progress')
  @ApiOperation({
    summary: 'Wizard progress checklist',
    description:
      'Returns which wizard steps are complete and if ready to publish.',
  })
  @ApiParam({ name: 'id', example: '1' })
  async getWizardProgress(@Param('id') id: string) {
    const data = await this.promoCouponsService.getWizardProgress(id);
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
    summary: 'Publish draft coupon',
    description: 'Validates required fields and sets status to PUBLISHED.',
  })
  @ApiParam({ name: 'id', example: '1' })
  async publish(@Param('id') id: string) {
    const data = await this.promoCouponsService.publish(id);
    return { data };
  }

  @Patch(':id/wizard')
  @ApiOperation({
    summary: 'Update coupon via wizard payload',
    description: 'Updates coupon and related validity, rules, applicability.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponWizardDto })
  async updateWizard(
    @Param('id') id: string,
    @Body() dto: UpdateCouponWizardDto,
  ) {
    const data = await this.promoCouponsService.updateWizard(id, dto);
    return { data };
  }

  @Patch(':id/wizard/steps/offer')
  @ApiOperation({ summary: 'Wizard Step 1 — Update offer basics' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: WizardStep1OfferDto })
  async updateWizardStep1(
    @Param('id') id: string,
    @Body() dto: WizardStep1OfferDto,
  ) {
    const data = await this.promoCouponsService.updateWizardStep1(id, dto);
    return { data };
  }

  @Patch(':id/wizard/steps/validity')
  @ApiOperation({ summary: 'Wizard Step 2 — Save validity window' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: WizardStep2ValidityDto })
  async saveWizardStep2(
    @Param('id') id: string,
    @Body() dto: WizardStep2ValidityDto,
  ) {
    const data = await this.promoCouponsService.saveWizardStep2(id, dto);
    return { data };
  }

  @Patch(':id/wizard/steps/rules')
  @ApiOperation({ summary: 'Wizard Step 3 — Save eligibility & limits' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: WizardStep3RulesDto })
  async saveWizardStep3(
    @Param('id') id: string,
    @Body() dto: WizardStep3RulesDto,
  ) {
    const data = await this.promoCouponsService.saveWizardStep3(id, dto);
    return { data };
  }

  @Patch(':id/wizard/steps/applicability')
  @ApiOperation({ summary: 'Wizard Step 4 — Save applicability scope' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: WizardStep4ApplicabilityDto })
  async saveWizardStep4(
    @Param('id') id: string,
    @Body() dto: WizardStep4ApplicabilityDto,
  ) {
    const data = await this.promoCouponsService.saveWizardStep4(id, dto);
    return { data };
  }

  @Patch(':id/wizard/steps/settings')
  @ApiOperation({ summary: 'Wizard Step 5 — Save checkout settings' })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: WizardStep5SettingsDto })
  async saveWizardStep5(
    @Param('id') id: string,
    @Body() dto: WizardStep5SettingsDto,
  ) {
    const data = await this.promoCouponsService.saveWizardStep5(id, dto);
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
