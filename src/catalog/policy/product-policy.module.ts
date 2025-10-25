import { ProductCatalogPolicy } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductPolicyController } from './product-policy.controller';
import { ProductPolicyService } from './product-policy.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProductCatalogPolicy], 'postgres')],
  controllers: [ProductPolicyController],
  providers: [ProductPolicyService], //ProductCatalogPolicyRepo
  exports: [], //ProductCatalogPolicyRepo
})
export class ProductPolicyModule {}
