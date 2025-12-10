import { Module } from '@nestjs/common';
import { CartModule as CartDataModule } from '@aoap/aoap-data-layer';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

@Module({
  imports: [CartDataModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}

