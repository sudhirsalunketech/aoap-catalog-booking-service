import { Module } from '@nestjs/common';
import { CommonModule, ExportModule } from '@aoap/aoap-data-layer';
import { ContactController } from './contact.controller';
import { ContactService } from './contact.service';

@Module({
  imports: [CommonModule, ExportModule],
  controllers: [ContactController],
  providers: [ContactService],
})
export class ContactModule {}
