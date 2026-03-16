import { Module } from '@nestjs/common';
import { StaticPagesModule } from './static-pages/static-pages.module';
import { SystemConfigModule } from './system-config/system-config.module';

@Module({
  imports: [StaticPagesModule, SystemConfigModule],
})
export class CommonModule {}
