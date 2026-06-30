import {
  CatalogPropertyAmenitiesRepo,
  CreatePropertyAmenityDto,
  ExportRepo,
  ExportRequestDto,
  FindAllPropertyAmenitiesDto,
  PrepareExportOptions,
  S3Service,
  UpdatePropertyAmenityDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PropertyAmenitiesService {
  private readonly context = PropertyAmenitiesService.name;

  constructor(
    private catalogPropertyAmenities: CatalogPropertyAmenitiesRepo,
    private s3Service: S3Service,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo, // injected export repo
  ) {}

  async createPropertyAmenity(dto: CreatePropertyAmenityDto) {
    this.logger.log(
      'Attempting to create property amenity...',
      this.context,
      dto,
    );
    const result =
      await this.catalogPropertyAmenities.createPropertyAmenity(dto);
    this.logger.log(
      'Property amenity created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property amenity created successfully',
      data: result,
    };
  }

  async findPropertyAmenityById(id: number) {
    this.logger.log(
      'Attempting to find property amenity by id...',
      this.context,
      { id },
    );
    const result =
      await this.catalogPropertyAmenities.findPropertyAmenityById(id);
    this.logger.log(
      'Found property amenity by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property amenity data retrieved successfully',
      data: result,
    };
  }

  async findAllPropertyAmenities({
    search,
    page,
    limit,
    status,
  }: FindAllPropertyAmenitiesDto) {
    this.logger.log(
      'Attempting to find all property amenities...',
      this.context,
    );
    const result = await this.catalogPropertyAmenities.findAllPropertyAmenities(
      {
        search,
        page,
        limit,
        status,
      },
    );
    this.logger.log(
      'Found all property amenities successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property amenities retrieved successfully',
      ...result,
    };
  }

  async updatePropertyAmenity(id: number, dto: UpdatePropertyAmenityDto) {
    this.logger.log(
      'Attempting to update property amenity by id...',
      this.context,
      { id },
    );

    // delete the deleted images from the bucket
    if (dto.deletedImages) {
      const deleted = Array.isArray(dto.deletedImages)
        ? dto.deletedImages
        : JSON.parse(dto.deletedImages);

      for (const imageUrl of deleted) {
        const key = imageUrl.split('.amazonaws.com/')[1];
        this.logger.log('Attempting to delete image file...', this.context, {
          file: key,
        });
        await this.s3Service.deleteObject(key);
        this.logger.log('Deleted image file successfully', this.context, {
          file: key,
        });
      }
    }

    const result = await this.catalogPropertyAmenities.updatePropertyAmenity(
      id,
      dto,
    );
    this.logger.log(
      'Updated property amenity by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property amenity updated successfully',
      data: result,
    };
  }

  async deletePropertyAmenity(id: number) {
    this.logger.log(
      'Attempting to delete property amenity by id...',
      this.context,
      { id },
    );
    await this.catalogPropertyAmenities.deletePropertyAmenity(id);
    this.logger.log(
      'Deleted property amenity by id successfully',
      this.context,
      { id },
    );
    return {
      success: true,
      message: 'Property amenity deleted successfully',
    };
  }

  async uploadImages(files: Express.Multer.File[]) {
    this.logger.log('Attempting to upload images...', this.context, {
      fileCount: files?.length,
    });

    const uploadedUrls: string[] = [];

    if (Array.isArray(files) && files.length > 0) {
      for (const file of files) {
        const fileData = file.originalname?.split('.');
        const fileExtension = fileData[fileData.length - 1];
        const uniqueKey = `public/catalog/property-amenities/${uuidv4()}.${fileExtension}`;

        this.logger.log(
          'Attempting to upload the image file...',
          this.context,
          { file: uniqueKey },
        );
        const response = await this.s3Service.putObject(uniqueKey, file.buffer);
        const fileUrl = response.url;
        this.logger.log('Uploaded the image file successfully', this.context, {
          file: fileUrl,
        });

        uploadedUrls.push(fileUrl);
      }
    }

    this.logger.log('Images uploaded successfully', this.context, {
      uploadedUrls,
    });
    return {
      success: true,
      uploadedUrls,
    };
  }

  public getPropertyAmenityExportProfile(): PrepareExportOptions & {
    filePrefix?: string;
    title?: string;
  } {
    return {
      flattenObjects: false,
      excludeContains: ['_internal', 'sensitive'],
      excludePrefixes: ['_'],
      excludeSuffixes: ['At', 'By'],
      requireAllPrimitive: true,
      requireAllNonNull: true,
      booleanToYesNo: true,
      includeOnly: [],
      filePrefix: 'property_amenities_export',
      title: 'Property Amenities Export Report',
    };
  }

  async export(query: FindAllPropertyAmenitiesDto, body: ExportRequestDto) {
    const opts = this.getPropertyAmenityExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () =>
        this.catalogPropertyAmenities.findAllPropertyAmenities(query),
    });

    return payload;
  }
}
