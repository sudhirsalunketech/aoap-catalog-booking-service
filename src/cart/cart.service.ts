import { Injectable } from '@nestjs/common';
import {
  CartRepo,
  AddCartItemDto,
  UpdateCartItemDto,
  DeleteCartItemDto,
  CartGuestInfoDto,
  CartLoginDto,
  CartShareDto,
  AddCartChargesDto,
  CreateCheckoutSessionDto,
} from '@aoap/aoap-data-layer';

@Injectable()
export class CartService {
  constructor(private readonly cartRepo: CartRepo) {}

  async addItemToCart(
    dto: AddCartItemDto,
    sessionTokenFromCookie?: string,
    guestIdFromJwt?: string,
  ) {
    return await this.cartRepo.addItemToCart(
      dto,
      sessionTokenFromCookie,
      guestIdFromJwt,
    );
  }

  async addGuestInfo(dto: CartGuestInfoDto) {
    return await this.cartRepo.addGuestInfo(dto);
  }

  async loginInCart(dto: CartLoginDto) {
    return await this.cartRepo.loginInCart(dto);
  }

  async shareCart(dto: CartShareDto) {
    return await this.cartRepo.shareCart(dto);
  }

  async addCharges(dto: AddCartChargesDto) {
    return await this.cartRepo.addCharges(dto);
  }

  async createCheckoutSession(dto: CreateCheckoutSessionDto) {
    return await this.cartRepo.createCheckoutSession(dto);
  }

  async getCartById(cartId: string) {
    return await this.cartRepo.getCartById(cartId);
  }

  async updateCartItem(dto: UpdateCartItemDto) {
    return await this.cartRepo.updateCartItem(dto);
  }

  async deleteCartItem(dto: DeleteCartItemDto) {
    return await this.cartRepo.deleteCartItem(dto);
  }
}

