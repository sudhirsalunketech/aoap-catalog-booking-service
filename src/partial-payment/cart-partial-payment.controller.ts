import {
  PartialPaymentOptionsResponseDto,
  PartialPaymentRulesApiResponseDto,
  PARTIAL_PAYMENT_RULES_RESPONSE_EXAMPLE,
} from '@aoap/aoap-data-layer';
import { Controller, Get, Param, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { getCartSessionTokenFromRequest } from './cart-session-token.util';
import { PartialPaymentService } from './partial-payment.service';

/** Verified test data: product 23 Standard King, unit 73, 2026-09-20 → 2026-09-23, total $955.80 */
const EXAMPLE_CART_ID = '62';

@ApiTags('Cart Partial Payment')
@Controller('carts')
export class CartPartialPaymentController {
  constructor(private readonly partialPaymentService: PartialPaymentService) {}

  @Get(':cartId/partial-payment-rules')
  @ApiOperation({
    summary: 'Get partial payment rules for a cart',
    description:
      'Public endpoint (no JWT). Returns partial-payment policy rules from system_config and check-in timing, ' +
      'including `requiresFullPayment` when check-in is within the full-prepayment window. ' +
      'Does not create a payment quote.\n\n' +
      'Cart session: `sessionToken` query param, or `cartSessionToken` cookie/header from POST /api/cart/add-item.',
  })
  @ApiParam({
    name: 'cartId',
    description: 'Cart ID from POST /api/cart/add-item',
    example: EXAMPLE_CART_ID,
  })
  @ApiQuery({
    name: 'sessionToken',
    required: false,
    description:
      'Cart session token from POST /api/cart/add-item (alternative to cartSessionToken cookie/header)',
    example: '8479af39-00cd-4aa0-b7df-04368c545be2',
  })
  @ApiResponse({
    status: 200,
    description:
      'Partial payment rules wrapped in `{ status, message, data }` (policy only, no amounts). `message` is a single human-readable string.',
    type: PartialPaymentRulesApiResponseDto,
    examples: {
      depositAllowed: {
        summary: 'Deposit allowed',
        value: PARTIAL_PAYMENT_RULES_RESPONSE_EXAMPLE,
      },
      fullPaymentRequired: {
        summary: 'Full payment required (within prepayment window)',
        value: {
          status: true,
          message:
            'Full payment is required. Check-in is in 0 day(s), within the 60-day prepayment window.',
          data: {
            partialPaymentEnabled: false,
            requiresFullPayment: true,
            daysUntilCheckIn: 0,
            quoteTtlMinutes: 20,
            depositPercent: 50,
            fullPrepaymentDays: 60,
          },
        },
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  @ApiBadRequestResponse({
    description:
      'Missing cart session token, invalid session token, or missing cart pricing',
  })
  async getPartialPaymentRules(
    @Param('cartId') cartId: string,
    @Req() req: Request,
  ): Promise<PartialPaymentRulesApiResponseDto> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    const data = await this.partialPaymentService.getPaymentOptions(
      cartId,
      sessionToken,
    );
    return {
      status: true,
      message: this.buildRulesMessage(data),
      data,
    };
  }

  private buildRulesMessage(data: PartialPaymentOptionsResponseDto): string {
    if (!data.partialPaymentEnabled) {
      const days = data.daysUntilCheckIn;
      if (days != null && days <= data.fullPrepaymentDays) {
        return `Full payment is required. Check-in is in ${days} day(s), within the ${data.fullPrepaymentDays}-day prepayment window.`;
      }
      return 'Partial payment is disabled. Full payment is required at checkout.';
    }
    return `Partial payment is available. A ${data.depositPercent}% deposit is allowed; payment quotes expire in ${data.quoteTtlMinutes} minutes.`;
  }
}
