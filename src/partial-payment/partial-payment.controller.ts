import {
  CalculatePartialPaymentDto,
  PartialPaymentCalculateApiResponseDto,
  PARTIAL_PAYMENT_CALCULATE_RESPONSE_EXAMPLE,
  PaymentOption,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOperation,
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

  @Post('calculate-payment')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PartialPaymentRateLimitGuard)
  @ApiOperation({
    summary: 'Calculate partial payment and create a payment quote',
    description:
      'Public endpoint (no JWT). Validates payment option (FULL_AMOUNT, DEPOSIT, CUSTOM_AMOUNT) against ' +
      'matrix-backed cart pricing including tax. Creates a short-lived payment quote (TTL 20 min). ' +
      'Pass returned paymentQuoteId to POST /api/payment/create-checkout-session.\n\n' +
      'Cart session: `sessionToken` in body, or `cartSessionToken` cookie/header from POST /api/cart/add-item.',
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
          sessionToken: '8479af39-00cd-4aa0-b7df-04368c545be2',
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
      'Payment quote created — returns paymentQuoteId, paymentOption, paymentAmount, currency, expiresAt',
    type: PartialPaymentCalculateApiResponseDto,
    examples: {
      deposit: {
        summary: 'Deposit quote ($477.90)',
        value: PARTIAL_PAYMENT_CALCULATE_RESPONSE_EXAMPLE,
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Missing cart session token, invalid amount, below minimum deposit, above total, or missing pricing',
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
  ): Promise<PartialPaymentCalculateApiResponseDto> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    const data = await this.partialPaymentService.calculatePayment(
      dto,
      sessionToken,
    );
    return {
      status: true,
      message: 'Partial payment quote created successfully',
      data,
    };
  }
}
