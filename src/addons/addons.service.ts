import { Injectable } from '@nestjs/common';
import { AddonsRepo } from '@aoap/aoap-data-layer';
import {
  CreateAddonDto,
  UpdateAddonDto,
  GetAddonsDto,
  AddonResponseDto,
  GetAddonsResponseDto,
  AddAddonToCartDto,
  AddAddonToCartResponseDto,
  GetActivitiesAddonsDto,
  GetActivitiesAddonsResponseDto,
  GetAddonDetailsDto,
  GetAddonDetailsResponseDto,
  RemoveAddonFromCartResponseDto,
  UpdateAddonCartDto,
  RemoveAddonFromCartDto,
} from '@aoap/aoap-data-layer';

@Injectable()
export class AddonsService {
  constructor(private readonly coreService: AddonsRepo) {}

  // ========== Admin CRUD ==========
  async create(dto: CreateAddonDto): Promise<AddonResponseDto> {
    return this.coreService.create(dto);
  }

  async findAll(dto: GetAddonsDto): Promise<GetAddonsResponseDto> {
    return this.coreService.findAll(dto);
  }

  async findOne(id: number): Promise<AddonResponseDto> {
    return this.coreService.findOne(id);
  }

  async update(id: number, dto: UpdateAddonDto): Promise<AddonResponseDto> {
    return this.coreService.update(id, dto);
  }

  async delete(id: number): Promise<{ deleted: boolean; message: string }> {
    return this.coreService.delete(id);
  }

  async restore(
    id: number,
  ): Promise<{ message: string; data: AddonResponseDto }> {
    return this.coreService.restore(id);
  }

  // ========== Activities‑facing listing & details ==========
  async getActivitiesAddons(
    dto: GetActivitiesAddonsDto,
  ): Promise<GetActivitiesAddonsResponseDto> {
    return this.coreService.getActivitiesAddons(dto);
  }

  async getActivitiesAddonDetails(
    addonId: string,
    dto: GetAddonDetailsDto,
  ): Promise<GetAddonDetailsResponseDto> {
    return this.coreService.getActivitiesAddonDetails(addonId, dto);
  }

  // ========== Cart operations ==========
  async addAddonToCart(
    dto: AddAddonToCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    return this.coreService.addAddonToCart(dto);
  }

  async updateAddonInCart(
    cartItemId: string,
    dto: UpdateAddonCartDto,
  ): Promise<AddAddonToCartResponseDto> {
    return this.coreService.updateAddonInCart(cartItemId, dto);
  }

  async removeAddonFromCart(
    dto: RemoveAddonFromCartDto,
  ): Promise<RemoveAddonFromCartResponseDto> {
    return this.coreService.removeAddonFromCart(dto);
  }
}
