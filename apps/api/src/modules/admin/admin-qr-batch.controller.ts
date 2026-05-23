import { Body, Controller, Get, Inject, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { QrCoreService } from '@ivs/qr-core';
import type { ProductSummary, SellerSummary } from '@ivs/shared-types';
import type { Request } from 'express';
import { QR_CORE_SERVICE } from '../qr-core/qr-core.tokens';
import { AdminGuard } from './admin.guard';

interface CreateQrBatchBody {
  sellerId: string;
  productId: string;
  skuId?: string;
  quantity: number;
}

interface GenerateQrBatchBody {
  productBatchId?: string;
  batchId?: string;
  serialNos?: string[];
  productSummary?: Partial<ProductSummary>;
  sellerSummary?: Partial<SellerSummary>;
  expiresAt?: string;
}

@Controller('/v1/admin')
@UseGuards(AdminGuard)
export class AdminQrBatchController {
  constructor(@Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService) {}

  @Post('qr-batches')
  async createBatch(@Body() body: CreateQrBatchBody, @Req() request: Request) {
    const batch = await this.qrCoreService.createQrBatch({
      sellerId: body.sellerId,
      productId: body.productId,
      skuId: body.skuId,
      quantity: body.quantity,
      actorId: getAdminActorId(request)
    });

    return toBatchResponse(batch);
  }

  @Post('qr-batches/:id/generate')
  async generateBatch(@Param('id') id: string, @Body() body: GenerateQrBatchBody) {
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch) {
      throw new NotFoundException('QR batch not found');
    }

    const productBatchId = body.productBatchId ?? body.batchId ?? id;
    const skuId = batch.skuId ?? body.productSummary?.skuId;

    if (!skuId) {
      throw new NotFoundException('QR batch SKU is required before generation');
    }

    const serialNos =
      body.serialNos && body.serialNos.length > 0
        ? body.serialNos
        : Array.from({ length: batch.quantity }, (_, index) => `${id}-${index + 1}`);
    const qrCodes = await this.qrCoreService.generateQrCodesForBatch({
      batchRecordId: id,
      productId: batch.productId,
      skuId,
      batchId: productBatchId,
      sellerId: batch.sellerId,
      serialNos,
      productSummary: {
        ...body.productSummary,
        productId: batch.productId,
        skuId,
        batchId: productBatchId
      },
      sellerSummary: body.sellerSummary
        ? {
            ...body.sellerSummary,
            sellerId: batch.sellerId
          }
        : undefined,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined
    });

    return {
      generatedCount: qrCodes.length,
      qrCodes: qrCodes.map(toQrCodeResponse)
    };
  }

  @Post('qr-batches/:id/pending-print')
  async markPendingPrint(@Param('id') id: string, @Req() request: Request) {
    return toBatchResponse(await this.qrCoreService.markBatchPendingPrint(id, getAdminActorId(request)));
  }

  @Post('qr-batches/:id/printed')
  async markPrinted(@Param('id') id: string, @Req() request: Request) {
    return toBatchResponse(await this.qrCoreService.markBatchPrinted(id, getAdminActorId(request)));
  }

  @Post('qr-batches/:id/activate')
  async activate(@Param('id') id: string, @Req() request: Request) {
    return toBatchResponse(await this.qrCoreService.activateBatch(id, getAdminActorId(request)));
  }

  @Post('qr-batches/:id/lock')
  async lock(@Param('id') id: string, @Req() request: Request) {
    return toBatchResponse(await this.qrCoreService.lockBatch(id, getAdminActorId(request)));
  }

  @Post('qr-batches/:id/void')
  async void(@Param('id') id: string, @Req() request: Request) {
    return toBatchResponse(await this.qrCoreService.voidBatch(id, getAdminActorId(request)));
  }

  @Get('qr-batches/:id')
  async getBatch(@Param('id') id: string) {
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch) {
      throw new NotFoundException('QR batch not found');
    }

    const qrCodes = await this.qrCoreService.getCodesByBatchId(id);
    return {
      ...toBatchResponse(batch),
      qrCodes: qrCodes.map(toQrCodeResponse)
    };
  }

  @Get('qr-codes/:publicCode')
  async getQrCode(@Param('publicCode') publicCode: string) {
    const qrCode = await this.qrCoreService.getQrCodeByPublicCode(publicCode);

    if (!qrCode) {
      throw new NotFoundException('QR code not found');
    }

    return toQrCodeResponse(qrCode);
  }
}

function getAdminActorId(request: Request): string | undefined {
  return request.header('x-admin-user-id') ?? undefined;
}

function toBatchResponse(batch: { id: string; sellerId: string; productId: string; skuId?: string; quantity: number; status: string; createdAt: Date }) {
  return {
    id: batch.id,
    sellerId: batch.sellerId,
    productId: batch.productId,
    skuId: batch.skuId,
    quantity: batch.quantity,
    status: batch.status,
    createdAt: batch.createdAt.toISOString()
  };
}

function toQrCodeResponse(qrCode: {
  publicCode: string;
  status: string;
  serialNo: string;
  productSummary?: ProductSummary;
  sellerSummary?: SellerSummary;
  createdAt: Date;
  activatedAt?: Date;
  expiresAt?: Date;
}) {
  return {
    publicCode: qrCode.publicCode,
    status: qrCode.status,
    serialNo: qrCode.serialNo,
    productSummary: qrCode.productSummary
      ? {
          name: qrCode.productSummary.name,
          brand: qrCode.productSummary.brand,
          skuCode: qrCode.productSummary.skuCode,
          batchCode: qrCode.productSummary.batchCode,
          publicRef: qrCode.productSummary.publicRef
        }
      : undefined,
    sellerSummary: qrCode.sellerSummary
      ? {
          displayName: qrCode.sellerSummary.displayName,
          verified: qrCode.sellerSummary.verified,
          publicRef: qrCode.sellerSummary.publicRef
        }
      : undefined,
    createdAt: qrCode.createdAt.toISOString(),
    activatedAt: qrCode.activatedAt?.toISOString(),
    expiresAt: qrCode.expiresAt?.toISOString()
  };
}
