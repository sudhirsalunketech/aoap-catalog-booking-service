import { Module } from '@nestjs/common';
import { ConcernModule } from './concern/concern.module';
import { StaticPagesModule } from './static-pages/static-pages.module';
import { SystemConfigModule } from './system-config/system-config.module';

@Module({
  imports: [StaticPagesModule, SystemConfigModule, ConcernModule],
})
export class CommonModule {}
