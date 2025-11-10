import { Module } from '@nestjs/common';
import { CategoryService } from '@/master/category/category.service';
import { CategoryController } from '@/master/category/category.controller';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  providers: [CategoryService],
  controllers: [CategoryController],
})
export class CategoryModule {}
