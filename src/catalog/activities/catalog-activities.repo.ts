import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  CreateActivityDto,
  FindAllActivitiesDto,
  UpdateActivityDto,
} from './activities.dto';

/**
 * Placeholder: persistence for product catalog activities is not wired in aoap-data-layer yet.
 * List returns empty; create/update throw until a real repo exists.
 */
@Injectable()
export class CatalogActivitiesRepo {
  async getAllProductActivities(_dto: FindAllActivitiesDto): Promise<{
    data: unknown[];
    total: number;
  }> {
    return { data: [], total: 0 };
  }

  async createActivity(_dto: CreateActivityDto): Promise<unknown> {
    throw new NotImplementedException(
      'Catalog activities persistence is not configured.',
    );
  }

  async updateActivity(
    _id: number,
    _dto: UpdateActivityDto,
  ): Promise<unknown> {
    throw new NotImplementedException(
      'Catalog activities persistence is not configured.',
    );
  }
}
