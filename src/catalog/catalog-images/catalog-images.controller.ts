import { SaveCatalogImagesDto } from '@aoap/aoap-data-layer';
import {
  type AuthenticatedStaffRequest,
  resolveStaffIdFromRequest,
} from '@/common/auth-request.util';
import { fileUploadConfig } from '@/config/config';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CatalogImagesService } from './catalog-images.service';

@ApiTags('Catalog Images')
@ApiBearerAuth('JWT-auth')
@Controller('catalog/catalog-images')
export class CatalogImagesController {
  constructor(private readonly catalogImagesService: CatalogImagesService) {}

  @Get()
  @ApiOperation({
    summary: 'Get catalog images grouped by section',
    description:
      'Returns featured images and sleeping arrangement images for a product.',
  })
  @ApiQuery({
    name: 'productId',
    required: true,
    type: Number,
    example: 101,
  })
  @ApiResponse({ status: 200, description: 'Catalog images retrieved' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async getCatalogImages(@Query('productId', ParseIntPipe) productId: number) {
    return this.catalogImagesService.getByProductId(productId);
  }

  @Put()
  @ApiOperation({
    summary: 'Save catalog images (featured + sleeping arrangements)',
    description:
      'Persists structured media rows and syncs featured URLs to productImages for backward compatibility.',
  })
  @ApiBody({ type: SaveCatalogImagesDto })
  @ApiResponse({ status: 200, description: 'Catalog images saved' })
  @ApiResponse({ status: 400, description: 'Invalid input' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  async saveCatalogImages(
    @Req() req: AuthenticatedStaffRequest,
    @Body() dto: SaveCatalogImagesDto,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return this.catalogImagesService.saveCatalogImages(dto, actorStaffId);
  }

  @Post('upload')
  @UseInterceptors(FilesInterceptor('images', fileUploadConfig.maxImages))
  @ApiOperation({
    summary: 'Upload catalog images to S3',
    description:
      'Uploads image files and returns URLs. Use PUT /catalog/catalog-images to persist metadata.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Images uploaded successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async uploadCatalogImages(
    @Req() req: AuthenticatedStaffRequest,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    resolveStaffIdFromRequest(req);

    if (!files?.length) {
      throw new BadRequestException('No images uploaded');
    }

    return this.catalogImagesService.uploadImages(files);
  }

  @Delete(':mediaId')
  @ApiOperation({ summary: 'Soft-delete a catalog image by media ID' })
  @ApiResponse({ status: 200, description: 'Catalog image deleted' })
  @ApiResponse({ status: 404, description: 'Media not found' })
  async deleteCatalogImage(
    @Req() req: AuthenticatedStaffRequest,
    @Param('mediaId', ParseIntPipe) mediaId: number,
  ) {
    const actorStaffId = resolveStaffIdFromRequest(req);
    return this.catalogImagesService.deleteMedia(mediaId, actorStaffId);
  }
}
