import { Module } from '@nestjs/common';
import { StaticPagesService } from './static-pages.service';
import { StaticPagesController } from './static-pages.controller';
import { CommonModule } from '@aoap/aoap-data-layer';

@Module({
  imports: [CommonModule],
  providers: [StaticPagesService],
  controllers: [StaticPagesController],
})
export class StaticPagesModule {}
