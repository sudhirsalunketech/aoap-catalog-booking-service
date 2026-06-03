import {
  CalculatePartialPaymentDto,
  CartRepo,
  PartialPaymentCalculateQuoteDataDto,
  PartialPaymentOptionsResponseDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class PartialPaymentService {
  constructor(private readonly cartRepo: CartRepo) {}

  getPaymentOptions(
    cartId: string,
    sessionToken: string,
  ): Promise<PartialPaymentOptionsResponseDto> {
    return this.cartRepo.getPartialPaymentOptions(cartId, sessionToken);
  }

  async calculatePayment(
    dto: CalculatePartialPaymentDto,
    sessionToken: string,
  ): Promise<PartialPaymentCalculateQuoteDataDto> {
    const quote = await this.cartRepo.calculatePartialPayment(
      dto,
      sessionToken,
    );
    return {
      paymentQuoteId: quote.paymentQuoteId,
      paymentOption: quote.paymentOption,
      paymentAmount: quote.paymentAmount,
      currency: quote.currency,
      expiresAt: quote.expiresAt,
    };
  }
}
