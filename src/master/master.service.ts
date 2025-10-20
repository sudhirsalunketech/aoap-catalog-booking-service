import {
  CreateProductCatalogAmenityDto,
  ProductCatalogRepo,
  UpdateProductCatalogAmenityDto,
  UpdateProductDto,
} from '@aoap/aoap-data-layer';
import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
@Injectable()
export class MasterService {
  constructor(private readonly productCatalogRepo: ProductCatalogRepo) {}

  async getSubCategories(code?: string) {
    return await this.productCatalogRepo.getSubCategories(code);
  }

  async getActiveCategories() {
    return await this.productCatalogRepo.getActiveCategories();
  }

  async getActiveAmenities(type?: string) {
    return await this.productCatalogRepo.getActiveAmenities(type);
  }

  async getAmenityById(amenityId: number) {
    return await this.productCatalogRepo.getAmenityById(amenityId);
  }

  async getById(productId: number) {
    const p = await this.productCatalogRepo.findById(productId);
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }

  async createProductCatalogAmenity(dto: CreateProductCatalogAmenityDto) {
    // 1️⃣ Check if product exists
    const product = await this.getById(dto.productId);
    if (!product) {
      return {
        code: HttpStatus.NOT_FOUND,
        message: `Product ${dto.productId} not found`,
        success: false,
      };
    }

    // 2️⃣ Try to create amenity
    const result = await this.productCatalogRepo.createRecord(dto);

    // 3️⃣ Return proper dynamic response
    if (result.isDuplicate) {
      return {
        code: HttpStatus.CONFLICT, // Conflict
        message: 'Amenity already exists for this product',
        success: false,
      };
    }

    return {
      code: HttpStatus.CREATED, // Created
      message: 'Amenity added successfully',
      success: true,
      data: result.data,
    };
  }

  async updateProductCatalogAmenity(dto: UpdateProductCatalogAmenityDto) {
    if (dto.productId === undefined || dto.amenityId === undefined) {
      throw new BadRequestException('productId and amenityId are required');
    }
    // 1️⃣ Check product exists
    const product = await this.getById(dto.productId);
    if (!product) {
      throw new NotFoundException(`Product ${dto.productId} not found`);
    }
    const updated = await this.productCatalogRepo.updateRecord(
      dto.productId,
      dto.amenityId,
      {},
    );

    if (!updated) {
      throw new NotFoundException(
        `Mapping with productId ${dto.productId} and amenityId ${dto.amenityId} not found`,
      );
    }

    return updated;
  }

  async deleteProductCatalogAmenity(productId: number, amenityId: number) {
    const deleted = await this.productCatalogRepo.deleteRecord(
      productId,
      amenityId,
    );
    if (!deleted) {
      throw new NotFoundException(
        `Mapping with productId ${productId} and amenityId ${amenityId} not found`,
      );
    }
    return { success: true };
  }

  async getAllProductCatalogAmenities() {
    return this.productCatalogRepo.getAll();
  }

  // ✅ Get all active properties
  async getAllActiveProperties() {
    return await this.productCatalogRepo.findAllActiveProperties();
  }

  // ✅ Get details by propertyId
  async getPropertyDetails(propertyId: number) {
    const property = await this.productCatalogRepo.findPropertyById(propertyId);
    if (!property) {
      throw new NotFoundException(`Property with ID ${propertyId} not found`);
    }
    return property;
  }
}
