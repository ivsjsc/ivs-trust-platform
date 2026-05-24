import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { QrCoreService } from '@ivs/qr-core';
import { CurrentUser, Roles } from '@ivs/auth-core';
import type { AuthenticatedUser } from '@ivs/auth-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QR_CORE_SERVICE } from '../qr-core/qr-core.tokens';

@Controller('/v1/sellers/me')
@Roles('SELLER', 'OWNER', 'ADMIN')
export class SellerQrController {
  constructor(
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService,
    private readonly prisma: PrismaService,
  ) {}

  private getSellerId(user: AuthenticatedUser): string {
    if (!user.sellerId) {
      throw new ForbiddenException('No seller profile linked to this user');
    }
    return user.sellerId;
  }

  @Get('dashboard')
  async getSellerDashboard(@CurrentUser() user: AuthenticatedUser) {
    const sellerId = this.getSellerId(user);

    const [totalProducts, totalQrBatches, totalQrCodes] = await Promise.all([
      this.prisma.product.count({ where: { sellerId } }),
      this.prisma.qrBatch.count({ where: { sellerId } }),
      this.prisma.qrCode.count({ where: { sellerId } }),
    ]);

    return {
      sellerId,
      totalProducts,
      totalQrBatches,
      totalQrCodes,
    };
  }

  @Get('qr-batches')
  async listQrBatches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const [data, total] = await Promise.all([
      this.prisma.qrBatch.findMany({
        where: { sellerId },
        select: {
          id: true,
          productId: true,
          skuId: true,
          quantity: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.qrBatch.count({ where: { sellerId } }),
    ]);

    return {
      data: data.map((b) => ({
        id: b.id,
        productId: b.productId,
        skuId: b.skuId,
        quantity: b.quantity,
        status: b.status,
        createdAt: b.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Post('qr-batches')
  async createQrBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { productId: string; skuId?: string; quantity: number },
  ) {
    const sellerId = this.getSellerId(user);

    const product = await this.prisma.product.findFirst({
      where: { id: body.productId, sellerId },
    });
    if (!product) {
      throw new ForbiddenException('Product not found or not owned by seller');
    }

    const batch = await this.qrCoreService.createQrBatch({
      sellerId,
      productId: body.productId,
      skuId: body.skuId,
      quantity: body.quantity,
      actorId: user.userId,
    });

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId,
      quantity: batch.quantity,
      status: batch.status,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  @Get('qr-batches/:id')
  async getQrBatch(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sellerId = this.getSellerId(user);
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('QR batch not found or not owned by seller');
    }

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId,
      quantity: batch.quantity,
      status: batch.status,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  @Get('qr-batches/:id/print-file')
  async getQrBatchPrintFile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sellerId = this.getSellerId(user);
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('QR batch not found or not owned by seller');
    }

    const qrCodes = await this.qrCoreService.getCodesByBatchId(id);
    return {
      batchId: id,
      qrCodes: qrCodes.map((qr) => ({
        publicCode: qr.publicCode,
        status: qr.status,
        serialNo: qr.serialNo,
      })),
    };
  }

  @Get('verification-logs')
  async listSellerVerificationLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const sellerQrCodes = await this.prisma.qrCode.findMany({
      where: { sellerId },
      select: { id: true },
    });
    const qrCodeIds = sellerQrCodes.map((q) => q.id);

    if (qrCodeIds.length === 0) {
      return { data: [], total: 0, page: Number(page) || 1, limit: take };
    }

    const [data, total] = await Promise.all([
      this.prisma.scanLog.findMany({
        where: { qrCodeId: { in: qrCodeIds } },
        select: {
          id: true,
          publicCode: true,
          result: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanLog.count({ where: { qrCodeId: { in: qrCodeIds } } }),
    ]);

    return {
      data: data.map((l) => ({
        id: l.id,
        publicCode: l.publicCode,
        result: l.result,
        createdAt: l.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('suspicious-alerts')
  async listSellerSuspiciousAlerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const sellerQrCodes = await this.prisma.qrCode.findMany({
      where: { sellerId },
      select: { id: true },
    });
    const qrCodeIds = sellerQrCodes.map((q) => q.id);

    if (qrCodeIds.length === 0) {
      return { data: [], total: 0, page: Number(page) || 1, limit: take };
    }

    const [data, total] = await Promise.all([
      this.prisma.scanRiskEvent.findMany({
        where: { qrCodeId: { in: qrCodeIds } },
        select: {
          id: true,
          ruleCode: true,
          severity: true,
          message: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanRiskEvent.count({ where: { qrCodeId: { in: qrCodeIds } } }),
    ]);

    return {
      data: data.map((a) => ({
        id: a.id,
        ruleCode: a.ruleCode,
        severity: a.severity,
        message: a.message,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('printer-profile')
  async getPrinterProfile(@CurrentUser() user: AuthenticatedUser) {
    const sellerId = this.getSellerId(user);
    const seller = await this.prisma.seller.findUnique({
      where: { id: sellerId },
      select: { id: true, displayName: true, metadata: true },
    });

    return {
      sellerId,
      displayName: seller?.displayName,
      printerConfig: (seller?.metadata as any)?.printerConfig ?? null,
    };
  }
}
