import {
  CalculatePartialPaymentDto,
  CartRepo,
  PartialPaymentOptionsResponseDto,
  PartialPaymentQuoteResponseDto,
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

  calculatePayment(
    dto: CalculatePartialPaymentDto,
    sessionToken: string,
  ): Promise<PartialPaymentQuoteResponseDto> {
    return this.cartRepo.calculatePartialPayment(dto, sessionToken);
  }
}
