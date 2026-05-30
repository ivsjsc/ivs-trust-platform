import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Public } from '@ivs/auth-core';
import { InternalKeyGuard } from './internal-key.guard';
import { ProductsService } from './products.service';

/**
 * Endpoint nội bộ (server-to-server) để đồng bộ sản phẩm catalog đã duyệt sang trust-platform.
 * Bỏ qua xác thực Firebase (@Public) nhưng bắt buộc shared secret qua InternalKeyGuard.
 */
@Controller('/v1/internal')
@Public()
@UseGuards(InternalKeyGuard)
export class InternalSyncController {
  constructor(private readonly productsService: ProductsService) {}

  @Post('products')
  async syncProduct(
    @Body()
    body: {
      firebaseUid: string;
      productId: string;
      name: string;
      brand?: string;
      category?: string;
      publicRef?: string;
    }
  ) {
    return this.productsService.syncCatalogProduct({
      firebaseUid: body.firebaseUid,
      productId: body.productId,
      name: body.name,
      brand: body.brand,
      category: body.category,
      publicRef: body.publicRef
    });
  }
}
