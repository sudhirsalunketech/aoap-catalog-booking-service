import { AddonResponseDto } from '@aoap/aoap-data-layer';

export type AdminAddonResponse = Omit<
  AddonResponseDto,
  | 'images'
  | 'createdAt'
  | 'updatedAt'
  | 'createdBy'
  | 'updatedBy'
  | 'categoryName'
  | 'subCategoryName'
>;

export function toAdminAddonResponse(
  addon: AddonResponseDto,
): AdminAddonResponse {
  const {
    images: _images,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    createdBy: _createdBy,
    updatedBy: _updatedBy,
    categoryName: _categoryName,
    subCategoryName: _subCategoryName,
    ...rest
  } = addon;
  return rest;
}
