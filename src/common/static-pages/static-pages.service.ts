import {
  CreateStaticPagesDto,
  FindStaticPagesDto,
  StaticPagesRepo,
  UpdateStaticPagesDto,
  WinstonLogger,
} from '@aoap/aoap-data-layer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class StaticPagesService {
  private readonly context = StaticPagesService.name;
  constructor(
    private readonly staticPagesRepo: StaticPagesRepo,
    private readonly logger: WinstonLogger,
  ) {}

  async findStaticPagesBySlug(slug: string) {
    this.logger.log('Attempting to find static page by slug...', this.context, {
      slug,
    });
    const staticPages = await this.staticPagesRepo.findStaticPagesBySlug(slug);
    this.logger.log('Static page found successfully', this.context, {
      staticPages,
    });

    return {
      success: true,
      message: 'Static page found successfully',
      data: staticPages,
    };
  }

  async findStaticPagesById(id: string) {
    this.logger.log('Attempting to find static page by id...', this.context, {
      id,
    });
    const staticPages = await this.staticPagesRepo.findStaticPagesById(id);
    this.logger.log('Static page found successfully', this.context, {
      staticPages,
    });

    return {
      success: true,
      message: 'Static page found successfully',
      data: staticPages,
    };
  }

  async findAllStaticPages(dto: FindStaticPagesDto) {
    this.logger.log(
      'Attempting to find all static pages...',
      this.context,
      dto,
    );
    const { data, total } = await this.staticPagesRepo.findAllStaticPages(dto);
    this.logger.log('All static pages found successfully', this.context, {
      data,
      total,
    });

    return {
      success: true,
      message: 'All static pages found successfully',
      data,
      total,
    };
  }

  async createStaticPages(dto: CreateStaticPagesDto) {
    this.logger.log('Attempting to create static page...', this.context, dto);
    const staticPages = await this.staticPagesRepo.createStaticPages(dto);
    this.logger.log('Static page created successfully', this.context, {
      staticPages,
    });

    return {
      success: true,
      message: 'Static page created successfully',
      data: staticPages,
    };
  }

  async updateStaticPages(id: string, dto: UpdateStaticPagesDto) {
    this.logger.log('Attempting to update static page...', this.context, {
      id,
      dto,
    });
    const staticPages = await this.staticPagesRepo.updateStaticPages(id, dto);
    this.logger.log('Static page updated successfully', this.context, {
      id,
      staticPages,
    });

    return {
      success: true,
      message: 'Static page updated successfully',
      data: staticPages,
    };
  }

  async deleteStaticPages(id: string) {
    this.logger.log('Attempting to delete static page...', this.context, {
      id,
    });
    const staticPages = await this.staticPagesRepo.deleteStaticPages(id);
    this.logger.log('Static page deleted successfully', this.context, {
      id,
      staticPages,
    });

    return {
      success: true,
      message: 'Static page deleted successfully',
      data: staticPages,
    };
  }

  async activateStaticPages(id: string) {
    this.logger.log('Attempting to activate static page...', this.context, {
      id,
    });
    const staticPages = await this.staticPagesRepo.activateStaticPages(id);
    this.logger.log('Static page activated successfully', this.context, {
      id,
      staticPages,
    });

    return {
      success: true,
      message: 'Static page activated successfully',
      data: staticPages,
    };
  }
}
