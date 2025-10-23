import { Module } from '@nestjs/common';
import { SubCategoryService } from './sub-category.service';
import { SubCategoryController } from './sub-category.controller';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  providers: [SubCategoryService],
  controllers: [SubCategoryController],
})
export class SubCategoryModule {}
