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
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PartialPaymentService } from './partial-payment.service';
import { PartialPaymentRateLimitGuard } from './partial-payment-rate-limit.guard';

/** Verified test data: product 23 Standard King, unit 73, 2026-09-20 → 2026-09-23, total $955.80 */
const EXAMPLE_CART_ID = '62';
const EXAMPLE_SESSION_TOKEN = '8479af39-00cd-4aa0-b7df-04368c545be2';

@ApiTags('Partial Payment')
@Controller('partial-payment')
export class PartialPaymentController {
  constructor(private readonly partialPaymentService: PartialPaymentService) {}

  @Get('options/:cartId')
  @ApiOperation({
    summary: 'Get partial payment options for a cart',
    description:
      'Returns server-calculated full amount, deposit amount, minimum custom amount, and tax breakdown ' +
      'from cart pricing (product matrix min_price + tax). Reads feature toggle and deposit rules from ' +
      'common.system_config. Does not create a payment quote.\n\n' +
      '**Prerequisite:** Create cart first via POST /api/cart/add-item (e.g. productId 23, unitId 73, ' +
      'startDate 2026-09-20, endDate 2026-09-23). Use returned cartId and sessionToken.',
  })
  @ApiParam({
    name: 'cartId',
    description: 'Cart ID from POST /api/cart/add-item',
    example: EXAMPLE_CART_ID,
  })
  @ApiQuery({
    name: 'sessionToken',
    required: true,
    description: 'Cart session token (UUID from add-item response)',
    example: EXAMPLE_SESSION_TOKEN,
  })
  @ApiOkResponse({
    description:
      'Payment options — example: full $955.80, deposit $477.90 (50%), min custom $477.90',
    type: PartialPaymentOptionsResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  @ApiBadRequestResponse({
    description: 'Invalid session token or missing cart pricing',
  })
  async getPaymentOptions(
    @Param('cartId') cartId: string,
    @Query('sessionToken') sessionToken: string,
  ): Promise<PartialPaymentOptionsResponseDto> {
    return this.partialPaymentService.getPaymentOptions(cartId, sessionToken);
  }

  @Post('calculate-payment')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PartialPaymentRateLimitGuard)
  @ApiOperation({
    summary: 'Calculate partial payment and create a payment quote',
    description:
      'Validates payment option (FULL_AMOUNT, DEPOSIT, CUSTOM_AMOUNT) against matrix-backed cart pricing ' +
      'including tax. Applies 50% deposit rule (or full prepayment within 60 days before check-in). ' +
      'Creates a short-lived payment quote in cart.payment_quotes (TTL 20 min). Pass returned paymentQuoteId to ' +
      'POST /api/payment/create-checkout-session when partial payment is enabled.',
  })
  @ApiBody({
    type: CalculatePartialPaymentDto,
    description:
      'Cart, session token, payment option. Verified example cart: product 23, unit 73, 3 nights, total $955.80.',
    examples: {
      'Deposit (50%) — $477.90': {
        summary: 'Pay 50% deposit (verified test case)',
        description:
          'Standard King 3-night stay. Deposit = $477.90 of $955.80 total.',
        value: {
          cartId: EXAMPLE_CART_ID,
          sessionToken: EXAMPLE_SESSION_TOKEN,
          paymentOption: PaymentOption.DEPOSIT,
        },
      },
      'Full amount — $955.80': {
        summary: 'Pay full booking total',
        value: {
          cartId: EXAMPLE_CART_ID,
          sessionToken: EXAMPLE_SESSION_TOKEN,
          paymentOption: PaymentOption.FULL_AMOUNT,
        },
      },
      'Custom amount — $487.90': {
        summary: 'Pay custom amount (>= min deposit $477.90)',
        value: {
          cartId: EXAMPLE_CART_ID,
          sessionToken: EXAMPLE_SESSION_TOKEN,
          paymentOption: PaymentOption.CUSTOM_AMOUNT,
          amount: 487.9,
        },
      },
      'Full with loyalty points': {
        summary: 'Full amount with loyalty points discount',
        value: {
          cartId: EXAMPLE_CART_ID,
          sessionToken: EXAMPLE_SESSION_TOKEN,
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
      'Invalid amount, below minimum deposit, above total, or missing pricing',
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
  ): Promise<PartialPaymentQuoteResponseDto> {
    return this.partialPaymentService.calculatePayment(dto);
  }
}
