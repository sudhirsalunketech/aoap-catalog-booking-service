import {
  GetMasterDropdownDto,
  MasterDropdownRepo,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class DropdownListService {
  private readonly context = DropdownListService.name;

  constructor(
    private readonly masterDropdownRepo: MasterDropdownRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async getDropdownList(dto: GetMasterDropdownDto) {
    this.logger.log('Fetching master dropdown list', this.context, dto);

    const result = await this.masterDropdownRepo.getDropdownList(dto);

    this.logger.log('Master dropdown list fetched', this.context, {
      tableName: dto.tableName,
      count: result.data.length,
      total: result.total,
    });

    return {
      success: true,
      message: 'Dropdown list fetched successfully',
      ...result,
    };
  }
}
