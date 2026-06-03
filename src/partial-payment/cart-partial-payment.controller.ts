import { PartialPaymentOptionsResponseDto } from '@aoap/aoap-data-layer';
import { Controller, Get, HttpStatus, Param, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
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
  @ApiCookieAuth('cartSessionToken')
  @ApiOperation({
    summary: 'Get partial payment rules for a cart',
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
      'Partial payment rules — example: full $955.80, deposit $477.90 (50%), min custom $477.90',
    type: PartialPaymentOptionsResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  @ApiBadRequestResponse({
    description:
      'Missing cartSessionToken cookie, invalid session token, or missing cart pricing',
  })
  async getPartialPaymentRules(
    @Param('cartId') cartId: string,
    @Req() req: Request,
  ): Promise<{
    statusCode: HttpStatus;
    message: string;
    data: PartialPaymentOptionsResponseDto;
  }> {
    const sessionToken = getCartSessionTokenFromRequest(req);
    const data = await this.partialPaymentService.getPaymentOptions(
      cartId,
      sessionToken,
    );
    return {
      statusCode: HttpStatus.OK,
      message: 'Partial payment rules retrieved successfully',
      data,
    };
  }
}
