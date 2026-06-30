import {
  ApplyPromoDto,
  CloneCouponDto,
  CouponAnalyticsQueryDto,
  CreateCouponDto,
  CreateCouponWizardDto,
  ExportRequestDto,
  FilterPromoCouponsDto,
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
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  type AuthenticatedStaffRequest,
  ensureBearerTokenPresent,
  resolveStaffIdFromRequest,
} from '../../common/auth-request.util';
import { attachExportStaffId } from '../../common/export-staff.util';
import { PromoCouponsService } from './promo-coupons.service';

@ApiTags('Promo Coupons')
@Controller('coupons/promo-coupons')
export class PromoCouponsController {
  private readonly logger = new Logger(PromoCouponsController.name);
  constructor(private readonly promoCouponsService: PromoCouponsService) {}

  @Post()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a promo coupon',
    description:
      'Creates a new promo coupon. If `code` is not provided, a unique 8-character alphanumeric code is generated automatically. Requires staff/admin Bearer JWT.',
  })
  @ApiBody({ type: CreateCouponDto })
  @ApiResponse({
    status: 201,
    description: 'Coupon created successfully',
    type: PromoCoupon,
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async create(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateCouponDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    this.logger.log(`Create request received: ${JSON.stringify(dto)}`);
    const data = await this.promoCouponsService.create(dto, actorStaffId);
    return { data };
  }

  @Post('steps/complete')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create coupon via all steps in one request',
    description:
      'Creates coupon + validity + rules + applicability in a single transaction. ' +
      'Use when the admin UI (or integrator) has the full payload ready. ' +
      'For step-by-step creation use `POST /steps/basic-details` then PATCH `/{id}/steps/*`. ' +
      'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({ type: CreateCouponWizardDto })
  @ApiResponse({
    status: 201,
    description: 'Coupon created (DRAFT or PUBLISHED depending on payload)',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createCouponFromSteps(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CreateCouponWizardDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    this.logger.log('Create coupon from steps request received');
    const data = await this.promoCouponsService.createCouponFromSteps(
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Post('steps/basic-details')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 1 — Basic Details (create draft)',
    description:
      'Inserts a DRAFT coupon with name, code, and description only. ' +
      'Returns `{ data: { couponId } }` for subsequent step PATCH calls. ' +
      'Does not require offer type or value yet. Requires staff/admin Bearer JWT.',
  })
  @ApiBody({ type: CouponStepBasicDetailsDto })
  @ApiResponse({
    status: 201,
    description: 'Draft coupon created',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createCouponStepBasicDetails(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CouponStepBasicDetailsDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.createCouponStepBasicDetails(
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Post('steps/offer')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Legacy — Coupon Step 1 (offer basics create)',
    description:
      'Creates a DRAFT coupon with type, code, name, value, and optional offer_metadata. ' +
      'Prefer `POST /steps/basic-details` + `PATCH /{id}/steps/offer-type` for the current admin UI flow. ' +
      'Requires staff/admin Bearer JWT.',
  })
  @ApiBody({ type: CouponStep1OfferDto })
  @ApiResponse({
    status: 201,
    description: 'Draft coupon created with offer basics',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async createCouponStep1(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: CouponStep1OfferDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.createCouponStep1(
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Post('validate')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Validate promo code against cart context',
    description:
      'Preview discount without applying to cart. ' +
      'Send booking context (subtotal, guestId, productIds, stayNights, etc.) to evaluate eligibility rules. ' +
      'Optional `cartId` loads subtotal from cart pricing when subtotal is omitted. ' +
      'Requires Bearer JWT (guest checkout or staff).',
  })
  @ApiBody({ type: ValidatePromoDto })
  @ApiResponse({
    status: 200,
    description: 'Validation result with discount preview',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async validatePromo(@Req() req: Request, @Body() dto: ValidatePromoDto) {
    ensureBearerTokenPresent(req);
    const data = await this.promoCouponsService.validatePromo(dto);
    return { data };
  }

  @Post('apply')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Apply promo code to cart session',
    description:
      'Validates the promo code, then persists the discount on cart pricing. ' +
      'Requires `cartId` (active cart session). Use `POST /validate` first if you only need a preview. ' +
      'Requires Bearer JWT (guest checkout or staff).',
  })
  @ApiBody({ type: ApplyPromoDto })
  @ApiResponse({
    status: 200,
    description: 'Promo applied to cart',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async applyPromo(@Req() req: Request, @Body() dto: ApplyPromoDto) {
    ensureBearerTokenPresent(req);
    const data = await this.promoCouponsService.applyPromo(dto);
    return { data };
  }

  @Get('offer-type-options')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'List reward activity and meal voucher options for step 2',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getOfferTypeOptions(@Req() req: AuthenticatedStaffRequest) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.getOfferTypeOptions();
    return { data };
  }

  @Get('generate-code')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Generate preview coupon code',
    description:
      'Returns a unique 8-character code for the Generate button. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async generateCode(@Req() req: AuthenticatedStaffRequest) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.generateCode();
    return { data };
  }

  @Get('analytics')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Coupon redemption analytics',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getAnalytics(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: CouponAnalyticsQueryDto,
  ) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.getAnalytics(query);
    return { data };
  }

  @Get('all')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'List all active coupons (no pagination)',
    description:
      'Used for dropdowns and selectors. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getAllSimple(@Req() req: AuthenticatedStaffRequest) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.findAllSimple();
    return { data };
  }

  @Get()
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'List promo coupons (search + filters + pagination)',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getAll(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FilterPromoCouponsDto,
  ) {
    resolveStaffIdFromRequest(req);
    return this.promoCouponsService.findAll(query);
  }

  @Post('export')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Export promo coupons using same filters as list API',
    description:
      'Export all filtered promo coupons as CSV or PDF. Filters match the GET list API; page and limit query params are ignored — records are fetched in batches of 10 until all matches are included. Requires staff/admin Bearer JWT.',
  })
  @ApiResponse({ status: 200, description: 'File download (CSV or PDF)' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async export(
    @Req() req: AuthenticatedStaffRequest,
    @Query() query: FilterPromoCouponsDto,
    @Body() body: ExportRequestDto,
    @Res() res: Response,
  ) {
    resolveStaffIdFromRequest(req);
    const payload = await this.promoCouponsService.export(
      query,
      attachExportStaffId(req, body),
    );

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payload.filename}"`,
    );

    return res.send(payload.payload);
  }

  @Get(':id/full')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get coupon with nested validity, rules, applicability, stats',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getFull(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.getFull(id);
    return { data };
  }

  @Get(':id/steps/progress')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Coupon step progress checklist',
    description:
      'Returns which coupon steps are complete and if ready to publish. Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getCouponProgress(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.getCouponProgress(id);
    return { data };
  }

  @Get(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get coupon by id',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({ status: 200, description: 'Coupon', type: PromoCoupon })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async getOne(@Req() req: AuthenticatedStaffRequest, @Param('id') id: string) {
    resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.getById(id);
    return { data };
  }

  @Post(':id/clone')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Clone an existing coupon as a new draft',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CloneCouponDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async clone(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CloneCouponDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.clone(id, dto, actorStaffId);
    return { data };
  }

  @Post(':id/publish')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 6 — Publish draft coupon',
    description:
      'Validates required fields and sets status to PUBLISHED. Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async publish(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.publish(id, actorStaffId);
    return { data };
  }

  @Patch(':id/steps')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update coupon via step payload',
    description:
      'Updates coupon and related validity, rules, applicability. Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponWizardDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateCouponFromSteps(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCouponWizardDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.updateCouponFromSteps(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/basic-details')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 1 — Basic Details (update draft)',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepBasicDetailsDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateCouponStepBasicDetails(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStepBasicDetailsDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.updateCouponStepBasicDetails(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/offer-type')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 2 — Offer Type',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepOfferTypeDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStepOfferType(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStepOfferTypeDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStepOfferType(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/eligibility-rules')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 4 — Eligibility Rules',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepEligibilityRulesDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStepEligibilityRules(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStepEligibilityRulesDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStepEligibilityRules(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/usage-limits')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 5 — Usage Limits',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStepUsageLimitsDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStepUsageLimits(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStepUsageLimitsDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStepUsageLimits(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/offer')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Legacy — Coupon Step 1 (update offer basics)',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep1OfferDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async updateCouponStep1(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStep1OfferDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.updateCouponStep1(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/validity')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Coupon Step 2 — Save validity window',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep2ValidityDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStep2(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStep2ValidityDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStep2(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/rules')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Coupon Step 3 — Save eligibility & limits',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep3RulesDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStep3(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStep3RulesDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStep3(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/applicability')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'UI Step 3 — Applicability scope',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep4ApplicabilityDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStep4(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStep4ApplicabilityDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStep4(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id/steps/settings')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Coupon Step 5 — Save checkout settings',
    description: 'Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: CouponStep5SettingsDto })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async saveCouponStep5(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: CouponStep5SettingsDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.saveCouponStep5(
      id,
      dto,
      actorStaffId,
    );
    return { data };
  }

  @Patch(':id')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Update promo coupon',
    description:
      'Partially updates an existing promo coupon. Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '1' })
  @ApiBody({ type: UpdateCouponDto })
  @ApiResponse({
    status: 200,
    description: 'Coupon updated successfully',
    type: PromoCoupon,
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async update(
    @Req() req: AuthenticatedStaffRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCouponDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    const data = await this.promoCouponsService.update(id, dto, actorStaffId);
    return { data };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Delete promo coupon',
    description:
      'Soft-deletes the promo coupon (is_active = false). Requires staff/admin Bearer JWT.',
  })
  @ApiParam({ name: 'id', example: '2' })
  @ApiResponse({
    status: 204,
    description: 'Coupon deleted successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Invalid or missing token',
  })
  async delete(@Req() req: AuthenticatedStaffRequest, @Param('id') id: string) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    await this.promoCouponsService.remove(id, actorStaffId);
  }
}
