import {
  CreateProductPolicyDto,
  ProductCatalogPolicy,
  ProductCatalogPolicyRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class ProductCatalogPolicyService {
  private readonly context = ProductCatalogPolicyService.name;
  constructor(
    private readonly policyRepo: ProductCatalogPolicyRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async createOrUpdatePolicy(dto: CreateProductPolicyDto): Promise<{
    success: boolean;
    message: string;
    data: ProductCatalogPolicy | null;
  }> {
    this.logger.log('Creating or updating product policy', this.context, {
      productId: dto.productId,
    });

    try {
      const existing = await this.policyRepo.findPolicyByProductId(
        dto.productId,
      );
      const { productId, createdBy, ...rest } = dto;

      const payload: Partial<ProductCatalogPolicy> = {
        ...rest,
        product: { productId } as any,
        checkInTime: this.parseToTime(rest.checkInTime),
        checkOutTime: this.parseToTime(rest.checkOutTime),
      };

      let result: ProductCatalogPolicy | null;

      if (existing) {
        payload.updatedBy = createdBy || 'system';
        await this.policyRepo.updatePolicy(existing.policyId, payload);
        result = await this.policyRepo.findPolicyByProductId(productId);

        this.logger.log('Product policy updated successfully', this.context, {
          productId,
          updatedBy: payload.updatedBy,
        });

        return {
          success: true,
          message: 'Product policy updated successfully',
          data: result,
        };
      }

      payload.createdBy = createdBy || 'system';
      result = await this.policyRepo.createPolicy(payload);

      this.logger.log('Product policy created successfully', this.context, {
        productId,
        createdBy: payload.createdBy,
      });

      return {
        success: true,
        message: 'Product policy created successfully',
        data: result,
      };
    } catch (error) {
      this.logger.error(
        'Error while creating or updating policy',
        error.stack,
        this.context,
        { message: error.message, productId: dto.productId },
      );
      throw error;
    }
  }

  async deletePolicyByProductId(
    productId: number,
    updatedBy?: string,
  ): Promise<{ success: boolean; message: string; data?: any }> {
    this.logger.log('Deleting (soft) product policy', this.context, {
      productId,
    });

    try {
      const existing = await this.policyRepo.findPolicyByProductId(productId);
      if (!existing) {
        this.logger.warn('Policy not found for deletion', this.context, {
          productId,
        });
        throw new NotFoundException(
          `Policy for product ${productId} not found`,
        );
      }

      const result = await this.policyRepo.deletePolicy(
        existing.policyId,
        updatedBy,
      );

      const response = {
        success: result.success,
        message: result.success
          ? `Policy for product ID ${productId} marked as inactive successfully`
          : result.message,
        data: {
          policyId: existing.policyId,
          productId,
          isActive: false,
          updatedBy: updatedBy || 'system',
        },
      };

      this.logger.log('Policy deletion completed', this.context, response);
      return response;
    } catch (error) {
      this.logger.error(
        'Error deleting policy by product ID',
        error.stack,
        this.context,
        { message: error.message, productId },
      );
      throw error;
    }
  }

  async activatePolicyByProductId(
    productId: number,
    updatedBy?: string,
  ): Promise<{ success: boolean; message: string; data?: any }> {
    this.logger.log('Activating product policy', this.context, { productId });

    try {
      const existing = await this.policyRepo.findPolicyByProductId(productId);
      if (!existing) {
        this.logger.warn('Policy not found for activation', this.context, {
          productId,
        });
        throw new NotFoundException(
          `Policy for product ${productId} not found`,
        );
      }

      const result = await this.policyRepo.activatePolicy(
        existing.policyId,
        updatedBy,
      );

      const response = {
        success: result.success,
        message: result.success
          ? `Policy for product ID ${productId} reactivated successfully`
          : result.message,
        data: {
          policyId: existing.policyId,
          productId,
          isActive: true,
          updatedBy: updatedBy || 'system',
        },
      };

      this.logger.log('Policy activation completed', this.context, response);
      return response;
    } catch (error) {
      this.logger.error(
        'Error activating policy by product ID',
        error.stack,
        this.context,
        { message: error.message, productId },
      );
      throw error;
    }
  }

  private parseToTime(timeString?: string): string {
    if (!timeString) return '00:00:00'; // fallback
    const parts = timeString.split(':');
    if (parts.length === 2) return `${parts[0]}:${parts[1]}:00`;
    if (parts.length === 3) return timeString;
    throw new Error(`Invalid time format: ${timeString}`);
  }
}
