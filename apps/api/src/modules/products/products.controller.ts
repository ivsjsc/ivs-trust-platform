import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { getActorId, getOptionalSellerId } from '../common/request-context';
import { ProductsService } from './products.service';

@Controller('/v1')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post('products')
  async createProduct(@Body() body: any, @Req() request: Request) {
    return this.productsService.createProduct({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      code: body.code,
      name: body.name,
      brand: body.brand,
      category: body.category,
      description: body.description,
      publicRef: body.publicRef
    });
  }

  @Get('products/:id')
  async getProduct(@Param('id') id: string, @Req() request: Request) {
    return this.productsService.getProductForSeller({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id
    });
  }

  @Patch('products/:id')
  async updateProduct(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.updateProduct({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id,
      patch: body
    });
  }

  @Post('products/:id/submit')
  async submitProduct(@Param('id') id: string, @Req() request: Request) {
    return this.productsService.submitProduct({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id
    });
  }

  @Post('products/:id/skus')
  async addSku(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.addSku({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id,
      skuCode: body.skuCode,
      name: body.name,
      attributes: body.attributes
    });
  }

  @Post('products/:id/batches')
  async addBatch(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.addBatch({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id,
      skuId: body.skuId,
      batchCode: body.batchCode,
      quantity: body.quantity,
      usesSerials: body.usesSerials,
      serialNos: body.serialNos,
      producedAt: body.producedAt,
      expiresAt: body.expiresAt
    });
  }

  @Post('products/:id/documents')
  async addDocument(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.addDocument({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId: id,
      documentType: body.documentType,
      storageKey: body.storageKey,
      checksum: body.checksum,
      metadata: body.metadata
    });
  }

  @Get('sellers/me/products')
  async listSellerProducts(@Req() request: Request) {
    return this.productsService.listSellerProducts({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request)
    });
  }

  @Post('sellers/me/products/:productId/qr-batches/request')
  async requestQrBatch(@Param('productId') productId: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.requestQrBatch({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      productId,
      productBatchId: body.productBatchId ?? body.batchId,
      quantity: body.quantity,
      serialNos: body.serialNos
    });
  }
}
