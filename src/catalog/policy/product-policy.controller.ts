import {
  CreateProductPolicyDto,
  UpdateProductPolicyDto,
} from '@aoap/aoap-data-layer';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductPolicyService } from './product-policy.service';
@ApiTags('Product Catalog Policies')
@Controller('catalog/product-policies')
export class ProductPolicyController {
  constructor(private readonly policyService: ProductPolicyService) {}

  //   @Post()
  //   @ApiOperation({ summary: 'Create a new product policy' })
  //   create(@Body() dto: CreateProductPolicyDto) {
  //     return this.policyService.createPolicy(dto);
  //   }

  //   @Get()
  //   @ApiOperation({ summary: 'Get all product policies' })
  //   getAll() {
  //     return this.policyService.getAllPolicies();
  //   }

  //   @Get(':id')
  //   @ApiOperation({ summary: 'Get a product policy by ID' })
  //   getOne(@Param('id', ParseIntPipe) id: number) {
  //     return this.policyService.getPolicyById(id);
  //   }

  //   @Put(':id')
  //   @ApiOperation({ summary: 'Update a product policy' })
  //   update(
  //     @Param('id', ParseIntPipe) id: number,
  //     @Body() dto: UpdateProductPolicyDto,
  //   ) {
  //     return this.policyService.updatePolicy(id, dto);
  //   }

  //   @Delete(':id')
  //   @ApiOperation({ summary: 'Delete a product policy' })
  //   remove(@Param('id', ParseIntPipe) id: number) {
  //     return this.policyService.deletePolicy(id);
  //   }
}
