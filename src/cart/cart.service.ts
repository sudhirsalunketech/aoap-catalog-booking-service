import {
  AddCartChargesDto,
  AddCartItemDto,
  CartGuestInfoDto,
  CartLoginDto,
  CartRepo,
  CartShareDto,
  CartShareResponseDto,
  CreateCheckoutSessionDto,
  DeleteCartItemDto,
  DeleteCartShareDto,
  RestoreCartShareDto,
  UpdateCartItemDto,
  UpdateCartShareDto,
  VerifyCartShareDto,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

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

  async shareCart(dto: CartShareDto): Promise<CartShareResponseDto> {
    return await this.cartRepo.shareCart(dto);
  }

  async getSharedCart(cartShareCode: string, cartId: string) {
    return await this.cartRepo.getSharedCart(cartShareCode, cartId);
  }

  async updateCartShare(
    dto: UpdateCartShareDto,
  ): Promise<CartShareResponseDto> {
    return await this.cartRepo.updateCartShare(dto);
  }

  async validateCartFromUrl(encryptedCartId: string) {
    return await this.cartRepo.validateCartFromUrl(encryptedCartId);
  }

  async verifyCartShare(encryptedCartId: string, dto: VerifyCartShareDto) {
    return await this.cartRepo.verifyCartShare(encryptedCartId, dto);
  }

  async verifyCartShareByCode(
    cartShareCode: string,
    cartId: string,
    email: string,
  ) {
    return await this.cartRepo.verifyCartShareByCode(
      cartShareCode,
      cartId,
      email,
    );
  }

  async deleteCartShare(dto: DeleteCartShareDto) {
    return await this.cartRepo.deleteCartShare(dto);
  }

  async restoreCartShare(dto: RestoreCartShareDto) {
    return await this.cartRepo.restoreCartShare(dto);
  }
}
