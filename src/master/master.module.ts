import { ProductCatalogModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { MasterController } from './master.controller';
import { MasterService } from './master.service';

@Module({
  imports: [ProductCatalogModule, S3Module],
  controllers: [MasterController],
  providers: [MasterService],
  exports: [MasterService], // optional, only if used in another module
})
export class MasterModule {}
