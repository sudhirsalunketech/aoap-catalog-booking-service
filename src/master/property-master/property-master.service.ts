import {
  CatalogPropertyMasterRepo,
  CreatePropertyMasterDto,
  ExportRepo,
  ExportRequestDto,
  FindAllPropertyMastersDto,
  PrepareExportOptions,
  S3Service,
  UpdatePropertyMasterDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PropertyMasterService {
  private readonly context = PropertyMasterService.name;

  constructor(
    private catalogPropertyMaster: CatalogPropertyMasterRepo,
    private s3Service: S3Service,
    private readonly logger: WinstonLogger,
    private readonly exportService: ExportRepo,
  ) {}

  async createPropertyMaster(
    dto: CreatePropertyMasterDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to create property master...',
      this.context,
      dto,
    );
    const result = await this.catalogPropertyMaster.createPropertyMaster(
      dto,
      actorStaffId,
    );
    this.logger.log(
      'Property master created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property master created successfully',
      data: result,
    };
  }

  async findPropertyMasterById(id: number) {
    this.logger.log(
      'Attempting to find property master by id...',
      this.context,
      { id },
    );
    const result = await this.catalogPropertyMaster.findPropertyMasterById(id);
    this.logger.log(
      'Found property master by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property master data retrieved successfully',
      data: result,
    };
  }

  async findAllPropertyMasters({
    search,
    page,
    limit,
    status,
  }: FindAllPropertyMastersDto) {
    this.logger.log('Attempting to find all property masters...', this.context);
    const result = await this.catalogPropertyMaster.findAllPropertyMaster({
      search,
      page,
      limit,
      status,
    });
    this.logger.log(
      'Found all property masters successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property master retrieved successfully',
      ...result,
    };
  }

  async updatePropertyMaster(
    id: number,
    dto: UpdatePropertyMasterDto,
    actorStaffId: string,
  ) {
    this.logger.log(
      'Attempting to update property master by id...',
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

    const result = await this.catalogPropertyMaster.updatePropertyMaster(
      id,
      dto,
      actorStaffId,
    );
    this.logger.log(
      'Updated property master by id successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Property master updated successfully',
      data: result,
    };
  }

  async deletePropertyMaster(id: number, actorStaffId: string) {
    this.logger.log(
      'Attempting to delete property master by id...',
      this.context,
      { id },
    );
    await this.catalogPropertyMaster.deletePropertyMaster(id, actorStaffId);
    this.logger.log(
      'Deleted property master by id successfully',
      this.context,
      {
        id,
      },
    );
    return {
      success: true,
      message: 'Property master deleted successfully',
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
        const uniqueKey = `public/catalog/property-masters/${uuidv4()}.${fileExtension}`;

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

  public getPropertyMasterExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'property_master_export',
      title: 'Property Master Export Report',
    };
  }

  async export(query: FindAllPropertyMastersDto, body: ExportRequestDto) {
    const opts = this.getPropertyMasterExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.catalogPropertyMaster.findAllPropertyMaster(query),
    });

    return payload;
  }
}
