import {
  CreateProductPolicyDto,
  //   ProductCatalogPolicyRepo,
  UpdateProductPolicyDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

@Injectable()
export class ProductPolicyService {
  //   constructor(private readonly policyRepo: ProductCatalogPolicyRepo) {}
  //   async createPolicy(dto: CreateProductPolicyDto) {
  //     // Example business rule: productId must not already have a policy
  //     const existing = await this.policyRepo.findPoliciesByProduct(dto.productId);
  //     if (existing.length > 0) {
  //       throw new BadRequestException('A policy already exists for this product');
  //     }
  //     return this.policyRepo.createPolicy(dto);
  //   }
  //   async getAllPolicies() {
  //     return this.policyRepo.findAllPolicies();
  //   }
  //   async getPolicyById(id: number) {
  //     const policy = await this.policyRepo.findPolicyById(id);
  //     if (!policy) throw new NotFoundException(`Policy with ID ${id} not found`);
  //     return policy;
  //   }
  //   async updatePolicy(id: number, dto: UpdateProductPolicyDto) {
  //     const existing = await this.getPolicyById(id);
  //     if (!existing) throw new NotFoundException('Policy not found');
  //     return this.policyRepo.updatePolicy(id, dto);
  //   }
  //   async deletePolicy(id: number) {
  //     const policy = await this.getPolicyById(id);
  //     if (!policy) throw new NotFoundException(`Policy ID ${id} not found`);
  //     await this.policyRepo.deletePolicy(id);
  //     return { message: `Policy ID ${id} deleted successfully` };
  //   }
}
