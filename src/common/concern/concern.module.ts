import { CommonModule, S3Module } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { ConcernController } from './concern.controller';
import { ConcernService } from './concern.service';

@Module({
  imports: [S3Module, CommonModule],
  controllers: [ConcernController],
  providers: [ConcernService],
  exports: [ConcernService],
})
export class ConcernModule {}

