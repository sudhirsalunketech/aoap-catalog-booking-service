import { Module } from '@nestjs/common';
import { ConcernModule } from './concern/concern.module';
import { ExpertAdviceModule } from './expert-advice/expert-advice.module';
import { StaticPagesModule } from './static-pages/static-pages.module';
import { SystemConfigModule } from './system-config/system-config.module';

@Module({
  imports: [StaticPagesModule, SystemConfigModule, ConcernModule, ExpertAdviceModule],
})
export class CommonModule {}
