import { AddonResponseDto } from '@aoap/aoap-data-layer';

export type AdminAddonResponse = Omit<
  AddonResponseDto,
  | 'productName'
  | 'images'
  | 'createdAt'
  | 'updatedAt'
  | 'createdBy'
  | 'updatedBy'
  | 'categoryName'
  | 'subCategoryName'
> & {
  imageUrls: string[];
};

function normalizeImageUrls(images: unknown): string[] {
  if (!images) return [];
  if (Array.isArray(images)) return images.map((item) => String(item));
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) return parsed.map((item) => String(item));
    } catch {
      return [images];
    }
  }
  return [];
}

export function toAdminAddonResponse(
  addon: AddonResponseDto,
): AdminAddonResponse {
  const {
    images,
    productName: _productName,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    createdBy: _createdBy,
    updatedBy: _updatedBy,
    categoryName: _categoryName,
    subCategoryName: _subCategoryName,
    ...rest
  } = addon;
  return {
    ...rest,
    imageUrls: normalizeImageUrls(images),
  };
}
