import { CategoryController } from '@/master/category/category.controller';
import { CategoryService } from '@/master/category/category.service';
import { ExportModule, ProductCatalogModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';

@Module({
  imports: [ProductCatalogModule, ExportModule],
  providers: [CategoryService],
  controllers: [CategoryController],
})
export class CategoryModule {}
