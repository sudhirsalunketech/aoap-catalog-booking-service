import { Injectable } from '@nestjs/common';
import { AddonsRepo } from '@aoap/aoap-data-layer';
import {
  SaveAddonDto,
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
import { AddonsAdminNotificationService } from './addons-admin-notification.service';

@Injectable()
export class AddonsService {
  constructor(
    private readonly coreService: AddonsRepo,
    private readonly adminNotificationService: AddonsAdminNotificationService,
  ) {}

  // ========== Admin CRUD ==========
  async createOrUpdate(
    dto: SaveAddonDto,
    actorStaffId: string,
  ): Promise<{ data: AddonResponseDto; action: 'created' | 'updated' }> {
    const result = await this.coreService.createOrUpdate(dto, actorStaffId);
    this.adminNotificationService.notifyAddonChanged(
      result.action,
      result.data,
      actorStaffId,
    );
    return result;
  }

  async findAll(dto: GetAddonsDto): Promise<GetAddonsResponseDto> {
    return this.coreService.findAll(dto);
  }

  async findOne(id: number): Promise<AddonResponseDto> {
    return this.coreService.findOne(id);
  }

  async update(
    id: number,
    dto: UpdateAddonDto,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
    const updated = await this.coreService.update(id, dto);
    this.adminNotificationService.notifyAddonChanged(
      'updated',
      updated,
      actorStaffId,
    );
    return updated;
  }

  async delete(id: number): Promise<{ deleted: boolean; message: string }> {
    return this.coreService.delete(id);
  }

  async restore(
    id: number,
  ): Promise<{ message: string; data: AddonResponseDto }> {
    return this.coreService.restore(id);
  }

  async publish(
    id: number,
    isPublished: number,
    actorStaffId: string,
  ): Promise<AddonResponseDto> {
    const updated = await this.coreService.publish(
      id,
      isPublished,
      actorStaffId,
    );
    this.adminNotificationService.notifyAddonChanged(
      'updated',
      updated,
      actorStaffId,
    );
    return updated;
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
