import { Injectable } from '@nestjs/common';
import {
  ActivitiesAddonsRepo,
  AddActivitiesAddonToBookingDto,
  AddActivitiesAddonToCartDto,
  AddActivitiesAddonToCartResponseDto,
  GetActivitiesAddonDetailsDto,
  GetActivitiesAddonDetailsResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  RemoveActivitiesAddonFromCartResponseDto,
  UpdateActivitiesAddonCartDto,
} from '@aoap/aoap-data-layer';

@Injectable()
export class ActivitiesAddonsService {
  constructor(private readonly coreService: ActivitiesAddonsRepo) {}

  getActivitiesAddons(
    dto: GetActivitiesAddonsDto,
  ): Promise<GetActivitiesAddonsResponseDto> {
    return this.coreService.getActivitiesAddons(dto);
  }

  getActivitiesAddonDetails(
    productId: string,
    dto: GetActivitiesAddonDetailsDto,
  ): Promise<GetActivitiesAddonDetailsResponseDto> {
    return this.coreService.getActivitiesAddonDetails(productId, dto);
  }

  addActivitiesAddonToCart(
    dto: AddActivitiesAddonToCartDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.coreService.addActivitiesAddonToCart(dto);
  }

  addActivitiesAddonToBooking(
    dto: AddActivitiesAddonToBookingDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.coreService.addActivitiesAddonToBooking(dto);
  }

  updateActivitiesAddonInCart(
    cartItemId: string,
    dto: UpdateActivitiesAddonCartDto,
  ): Promise<AddActivitiesAddonToCartResponseDto> {
    return this.coreService.updateActivitiesAddonInCart(cartItemId, dto);
  }

  removeActivitiesAddonFromCart(
    cartItemId: string,
  ): Promise<RemoveActivitiesAddonFromCartResponseDto> {
    return this.coreService.removeActivitiesAddonFromCart(cartItemId);
  }
}
