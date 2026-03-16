import { CreateProductPolicyDto } from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductCatalogPolicyService } from './catalog-product-policy.service';

@ApiTags('Product Catalog Policy')
@ApiBearerAuth('JWT-auth')
@Controller('catalog/policy')
export class ProductCatalogPolicyController {
  constructor(private readonly policyService: ProductCatalogPolicyService) {}

  @Post()
  @ApiOperation({ summary: 'Create or Update product policy' })
  async createOrUpdate(@Body() dto: CreateProductPolicyDto) {
    return await this.policyService.createOrUpdatePolicy(dto);
  }

  @Delete(':productId')
  @ApiOperation({ summary: 'Delete product policy by productId' })
  async deletePolicy(@Param('productId') productId: number) {
    return await this.policyService.deletePolicyByProductId(productId);
  }

  @Patch('activate/:productId')
  async activatePolicyByProductId(
    @Param('productId', ParseIntPipe) productId: number,
    @Body('updatedBy') updatedBy?: string,
  ) {
    if (!updatedBy) updatedBy = 'system';
    return this.policyService.activatePolicyByProductId(productId, updatedBy);
  }
}
