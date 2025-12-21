import { Module } from '@nestjs/common';
import { StaticPagesModule } from './static-pages/static-pages.module';

@Module({
  imports: [StaticPagesModule]
})
export class CommonModule {}
