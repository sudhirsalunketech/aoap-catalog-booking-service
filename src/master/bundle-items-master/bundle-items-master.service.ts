import {
  CatalogBundleItemsMasterRepo,
  CreateBundleItemsMasterDto,
  ExportRepo,
  ExportRequestDto,
  FindAllBundleItemsMasterDto,
  PrepareExportOptions,
  S3Service,
  UpdateBundleItemsMasterDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class BundleItemsMasterService {
  private readonly context = BundleItemsMasterService.name;

  constructor(
    private readonly logger: WinstonLogger,
    private readonly bundleItemsMasterRepo: CatalogBundleItemsMasterRepo,
    private readonly s3Service: S3Service,
    private readonly exportService: ExportRepo,
  ) {}

  async createBundleItemsMaster(dto: CreateBundleItemsMasterDto) {
    this.logger.log(
      'Attempting to create bundle item master...',
      this.context,
      dto,
    );
    const result = await this.bundleItemsMasterRepo.createBundleItemMaster(dto);
    this.logger.log(
      'Bundle item master created successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Bundle item master created successfully',
      data: result,
    };
  }

  async updateBundleItemsMaster(id: string, dto: UpdateBundleItemsMasterDto) {
    this.logger.log(
      'Attempting to update bundle item master...',
      this.context,
      dto,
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

    const result = await this.bundleItemsMasterRepo.updateBundleItemsMaster(
      id,
      dto,
    );
    this.logger.log(
      'Bundle item master updated successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Bundle item master updated successfully',
      data: result,
    };
  }

  async findAllBundleItemsMaster(dto: FindAllBundleItemsMasterDto) {
    this.logger.log(
      'Attempting to find all bundle items master...',
      this.context,
      dto,
    );
    const result =
      await this.bundleItemsMasterRepo.findAllBundleItemsMaster(dto);
    this.logger.log(
      'Fetch all bundle items master data successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Fetch all bundle items master data successfully',
      ...result,
    };
  }

  async findBundleItemsMasterById(id: string) {
    this.logger.log(
      'Attempting to find bundle items master by id...',
      this.context,
      { id },
    );
    const result =
      await this.bundleItemsMasterRepo.findBundleItemsMasterById(id);
    this.logger.log(
      'Found bundle item master successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Found bundle item master successfully',
      data: result,
    };
  }

  async deleteBundleItemMaster(id: string) {
    this.logger.log(
      'Attempting to find bundle items master by id...',
      this.context,
      { id },
    );
    const result = await this.bundleItemsMasterRepo.deleteBundleItemsMaster(id);
    this.logger.log(
      'Deleted bundle item master successfully',
      this.context,
      result,
    );
    return {
      success: true,
      message: 'Deleted bundle item master successfully',
      data: result,
    };
  }

  async publishBundleItemMaster(id: string, isPublished: number = 1) {
    this.logger.log(
      `Attempting to ${isPublished === 1 ? 'publish' : 'unpublish'} bundle item master...`,
      this.context,
      { id, isPublished },
    );
    const result = await this.bundleItemsMasterRepo.publishBundleItemMaster(
      id,
      isPublished,
    );
    this.logger.log(
      `Bundle item master ${isPublished === 1 ? 'published' : 'unpublished'} successfully`,
      this.context,
      result,
    );
    return {
      success: true,
      message: `Bundle item master ${isPublished === 1 ? 'published' : 'unpublished'} successfully`,
      data: result,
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
        const uniqueKey = `public/catalog/bundle-items-masters/${uuidv4()}.${fileExtension}`;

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

  public getBundleItemsExportProfile(): PrepareExportOptions & {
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
      filePrefix: 'bundle_items_export',
      title: 'Bundle Items Export Report',
    };
  }

  async export(query: FindAllBundleItemsMasterDto, body: ExportRequestDto) {
    const opts = this.getBundleItemsExportProfile();

    const payload = await this.exportService.exportUsingProfile({
      opts,
      fileType: body?.fileType,
      title: body?.title,
      exportedByStaffId: body?.exportedByStaffId,
      fetchFn: () => this.bundleItemsMasterRepo.findAllBundleItemsMaster(query),
    });

    return payload;
  }
}
