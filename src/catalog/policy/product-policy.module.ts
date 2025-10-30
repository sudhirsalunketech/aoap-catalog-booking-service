import {
  ProductCatalogPolicy,
  ProductCatalogPolicyModule,
  ProductCatalogRepo,
} from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductCatalogPolicyController } from './catalog-product-policy.controller';
import { ProductCatalogPolicyService } from './catalog-product-policy.service';

@Module({
  imports: [ProductCatalogPolicyModule, ProductCatalogPolicy],
  controllers: [ProductCatalogPolicyController],
  providers: [ProductCatalogPolicyService],
  exports: [ProductCatalogPolicyService],
})
export class CatalogPolicyModule {}
