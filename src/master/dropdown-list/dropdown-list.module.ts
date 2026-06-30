import { CommonModule } from '@aoap/aoap-data-layer';
import { Module } from '@nestjs/common';
import { DropdownListController } from './dropdown-list.controller';
import { DropdownListService } from './dropdown-list.service';

@Module({
  imports: [CommonModule],
  controllers: [DropdownListController],
  providers: [DropdownListService],
})
export class DropdownListModule {}
