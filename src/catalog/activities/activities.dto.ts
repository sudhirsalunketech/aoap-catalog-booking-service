/** Query/body shapes for catalog activities (local until exported from @aoap/aoap-data-layer). */
export class FindAllActivitiesDto {
  page?: string | number;
  limit?: string | number;
  [key: string]: unknown;
}

export class CreateActivityDto {
  images?: string[];
  [key: string]: unknown;
}

export class UpdateActivityDto {
  images?: string[];
  deletedImages?: string | string[];
  [key: string]: unknown;
}
