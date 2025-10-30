import {
  CreateProductPolicyDto,
  ProductCatalogPolicy,
  ProductCatalogPolicyRepo,
} from '@aoap/aoap-data-layer';
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class ProductCatalogPolicyService {
  constructor(private readonly policyRepo: ProductCatalogPolicyRepo) {}

  async createOrUpdatePolicy(dto: CreateProductPolicyDto): Promise<{
    success: boolean;
    message: string;
    data: ProductCatalogPolicy;
  }> {
    const existing = await this.policyRepo.findPolicyByProductId(dto.productId);

    const { productId, createdBy, ...rest } = dto;

    // Prepare payload with relation and time parsing
    const payload: Partial<ProductCatalogPolicy> = {
      ...rest,
      product: { productId } as any,
      checkInTime: this.parseToTime(rest.checkInTime),
      checkOutTime: this.parseToTime(rest.checkOutTime),
    };

    let result: ProductCatalogPolicy;

    if (existing) {
      // If updating, set updatedBy
      payload.updatedBy = createdBy || 'system';

      await this.policyRepo.updatePolicy(existing.policyId, payload);
      result = await this.policyRepo.findPolicyByProductId(productId);

      return {
        success: true,
        message: 'Product policy updated successfully',
        data: result,
      };
    }

    // If creating new, set createdBy
    payload.createdBy = createdBy || 'system';
    result = await this.policyRepo.createPolicy(payload);

    return {
      success: true,
      message: 'Product policy created successfully',
      data: result,
    };
  }

  async deletePolicyByProductId(
    productId: number,
    updatedBy?: string,
  ): Promise<{ success: boolean; message: string; data?: any }> {
    const existing = await this.policyRepo.findPolicyByProductId(productId);

    if (!existing) {
      throw new NotFoundException(`Policy for product ${productId} not found`);
    }

    // Use the repository’s soft delete
    const result = await this.policyRepo.deletePolicy(
      existing.policyId,
      updatedBy,
    );

    return {
      success: result.success,
      message: result.success
        ? `Policy for product ID ${productId} marked as inactive successfully`
        : result.message,
      data: {
        policyId: existing.policyId,
        productId: productId,
        isActive: false,
        updatedBy: updatedBy || 'system',
      },
    };
  }

  private parseToTime(timeString?: string): string {
    if (!timeString) return '00:00:00'; // fallback
    const parts = timeString.split(':');
    if (parts.length === 2) return `${parts[0]}:${parts[1]}:00`;
    if (parts.length === 3) return timeString;
    throw new Error(`Invalid time format: ${timeString}`);
  }

  async activatePolicyByProductId(
    productId: number,
    updatedBy?: string,
  ): Promise<{ success: boolean; message: string; data?: any }> {
    const existing = await this.policyRepo.findPolicyByProductId(productId);

    if (!existing) {
      throw new NotFoundException(`Policy for product ${productId} not found`);
    }

    // Use the repository’s activate method
    const result = await this.policyRepo.activatePolicy(
      existing.policyId,
      updatedBy,
    );

    return {
      success: result.success,
      message: result.success
        ? `Policy for product ID ${productId} reactivated successfully`
        : result.message,
      data: {
        policyId: existing.policyId,
        productId: productId,
        isActive: true,
        updatedBy: updatedBy || 'system',
      },
    };
  }
}
