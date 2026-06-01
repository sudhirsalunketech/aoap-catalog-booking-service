import {
  CalculatePartialPaymentDto,
  PartialPaymentOptionsResponseDto,
  PartialPaymentQuoteResponseDto,
  PaymentOption,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { getCartSessionTokenFromRequest } from './cart-session-token.util';
import { PartialPaymentService } from './partial-payment.service';
import { PartialPaymentRateLimitGuard } from './partial-payment-rate-limit.guard';

/** Verified test data: product 23 Standard King, unit 73, 2026-09-20 → 2026-09-23, total $955.80 */
const EXAMPLE_CART_ID = '62';

@ApiTags('Partial Payment')
@Controller('partial-payment')
export class PartialPaymentController {
  constructor(private readonly partialPaymentService: PartialPaymentService) {}

  @Get('options/:cartId')
  @ApiCookieAuth('cartSessionToken')
  @ApiOperation({
    summary: 'Get partial payment options for a cart',
    description:
      'Returns server-calculated full amount, deposit amount, minimum custom amount, and tax breakdown ' +
      'from cart pricing (product matrix min_price + tax). Reads feature toggle and deposit rules from ' +
      'common.system_config. Does not create a payment quote.\n\n' +
      '**Prerequisite:** Create cart first via POST /api/cart/add-item (e.g. productId 23, unitId 73, ' +
      'startDate 2026-09-20, endDate 2026-09-23). The `cartSessionToken` httpOnly cookie is set automatically.',
  })
  @ApiParam({
    name: 'cartId',
    description: 'Cart ID from POST /api/cart/add-item',
    example: EXAMPLE_CART_ID,
  })
  @ApiOkResponse({
    description:
      'Payment options — example: full $955.80, deposit $477.90 (50%), min custom $477.90',
    type: PartialPaymentOptionsResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  @ApiBadRequestResponse({
    description:
      'Missing cartSessionToken cookie, invalid session token, or missing cart pricing',
  })
  async getPaymentOptions(
    @Param('cartId') cartId: string,
    @Req() req: Request,
  ): Promise<PartialPaymentOptionsResponseDto> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    return this.partialPaymentService.getPaymentOptions(cartId, sessionToken);
  }

  @Post('calculate-payment')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PartialPaymentRateLimitGuard)
  @ApiCookieAuth('cartSessionToken')
  @ApiOperation({
    summary: 'Calculate partial payment and create a payment quote',
    description:
      'Validates payment option (FULL_AMOUNT, DEPOSIT, CUSTOM_AMOUNT) against matrix-backed cart pricing ' +
      'including tax. Applies 50% deposit rule (or full prepayment within 60 days before check-in). ' +
      'Creates a short-lived payment quote in cart.payment_quotes (TTL 20 min). Pass returned paymentQuoteId to ' +
      'POST /api/payment/create-checkout-session when partial payment is enabled.\n\n' +
      'Requires the `cartSessionToken` httpOnly cookie from POST /api/cart/add-item (not sent in request body).',
  })
  @ApiBody({
    type: CalculatePartialPaymentDto,
    description:
      'Cart ID and payment option. Session is validated via cartSessionToken cookie. ' +
      'Verified example cart: product 23, unit 73, 3 nights, total $955.80.',
    examples: {
      'Deposit (50%) — $477.90': {
        summary: 'Pay 50% deposit (verified test case)',
        description:
          'Standard King 3-night stay. Deposit = $477.90 of $955.80 total.',
        value: {
          cartId: EXAMPLE_CART_ID,
          paymentOption: PaymentOption.DEPOSIT,
        },
      },
      'Full amount — $955.80': {
        summary: 'Pay full booking total',
        value: {
          cartId: EXAMPLE_CART_ID,
          paymentOption: PaymentOption.FULL_AMOUNT,
        },
      },
      'Custom amount — $487.90': {
        summary: 'Pay custom amount (>= min deposit $477.90)',
        value: {
          cartId: EXAMPLE_CART_ID,
          paymentOption: PaymentOption.CUSTOM_AMOUNT,
          amount: 487.9,
        },
      },
      'Full with loyalty points': {
        summary: 'Full amount with loyalty points discount',
        value: {
          cartId: EXAMPLE_CART_ID,
          paymentOption: PaymentOption.FULL_AMOUNT,
          useLoyaltyPoints: true,
          loyaltyPointsAmount: 3200,
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description:
      'Payment quote created — deposit example returns paymentAmount 477.90',
    type: PartialPaymentQuoteResponseDto,
  })
  @ApiBadRequestResponse({
    description:
      'Missing cartSessionToken cookie, invalid amount, below minimum deposit, above total, or missing pricing',
    schema: {
      examples: {
        belowMinimum: {
          summary: 'Custom amount below deposit',
          value: {
            statusCode: 400,
            message:
              'Payment amount must be at least $477.90 (minimum deposit). Full booking total is $955.80.',
            error: 'Bad Request',
          },
        },
        aboveTotal: {
          summary: 'Custom amount above total',
          value: {
            statusCode: 400,
            message:
              'Payment amount cannot exceed the booking total of $955.80.',
            error: 'Bad Request',
          },
        },
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  async calculatePayment(
    @Body() dto: CalculatePartialPaymentDto,
    @Req() req: Request,
  ): Promise<PartialPaymentQuoteResponseDto> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    return this.partialPaymentService.calculatePayment(dto, sessionToken);
  }
}
