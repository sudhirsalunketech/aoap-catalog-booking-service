import { Module } from '@nestjs/common';
import { PropertyMasterController } from './property-master.controller';
import { PropertyMasterService } from './property-master.service';
import { ProductCatalogModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [ProductCatalogModule],
  controllers: [PropertyMasterController],
  providers: [PropertyMasterService],
})
export class PropertyMasterModule {}
