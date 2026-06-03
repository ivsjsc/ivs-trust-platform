import { Body, Controller, Get, NotFoundException, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@ivs/auth-core';
import type { AuthenticatedUser } from '@ivs/auth-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AdminGuard } from './admin.guard';

@Controller('/v1/admin/qr')
@UseGuards(AdminGuard)
export class AdminQrDashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('dashboard')
  async getDashboard() {
    const [
      totalEnterprises,
      totalQrCodesIssued,
      totalVerifications,
      suspiciousAlerts,
    ] = await Promise.all([
      this.prisma.seller.count(),
      this.prisma.qrCode.count(),
      this.prisma.scanLog.count(),
      this.prisma.scanRiskEvent.count({ where: { status: 'OPEN' } }),
    ]);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const previousPeriodStart = new Date();
    previousPeriodStart.setDate(previousPeriodStart.getDate() - 60);

    const [currentAlerts, previousAlerts] = await Promise.all([
      this.prisma.scanRiskEvent.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.scanRiskEvent.count({
        where: {
          createdAt: { gte: previousPeriodStart, lt: thirtyDaysAgo },
        },
      }),
    ]);

    const alertDeltaPercent =
      previousAlerts > 0
        ? Math.round(((currentAlerts - previousAlerts) / previousAlerts) * 100)
        : currentAlerts > 0
        ? 100
        : 0;

    const enterprises = await this.prisma.seller.findMany({
      select: { id: true, status: true },
    });
    const enterpriseStatus = [
      { status: 'ACTIVE', count: enterprises.filter((e) => e.status === 'ACTIVE').length },
      { status: 'INACTIVE', count: enterprises.filter((e) => e.status !== 'ACTIVE').length },
    ];

    return {
      totalEnterprises,
      totalQrCodesIssued,
      totalVerifications,
      suspiciousAlerts,
      alertDeltaPercent,
      enterpriseStatus,
    };
  }

  @Get('enterprises')
  async listEnterprises(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('direction') direction?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;
    const orderField = sort === 'displayName' ? 'displayName' : 'createdAt';
    const orderDir = direction === 'asc' ? 'asc' : 'desc';

    const where: any = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { displayName: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.seller.findMany({
        where,
        select: {
          id: true,
          code: true,
          displayName: true,
          status: true,
          createdAt: true,
        },
        orderBy: { [orderField]: orderDir },
        skip,
        take,
      }),
      this.prisma.seller.count({ where }),
    ]);

    return {
      data: data.map((s) => ({
        id: s.id,
        code: s.code,
        displayName: s.displayName,
        status: s.status,
        createdAt: s.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('verification-logs')
  async listVerificationLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('result') result?: string,
    @Query('publicCode') publicCode?: string,
    @Query('sellerId') sellerId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const where: any = {};
    if (result) where.result = result;
    if (publicCode) where.publicCode = { contains: publicCode, mode: 'insensitive' };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    // Nếu filter theo sellerId thì cần lấy qrCodeId thuộc seller đó trước
    if (sellerId) {
      const qrCodes = await this.prisma.qrCode.findMany({
        where: { sellerId },
        select: { id: true },
      });
      where.qrCodeId = { in: qrCodes.map((q) => q.id) };
    }

    const [data, total] = await Promise.all([
      this.prisma.scanLog.findMany({
        where,
        select: {
          id: true,
          qrCodeId: true,
          publicCode: true,
          result: true,
          qrStatus: true,
          ipAddress: true,
          ipHash: true,
          userAgent: true,
          userId: true,
          riskScore: true,
          gpsConsent: true,
          latitude: true,
          longitude: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanLog.count({ where }),
    ]);

    // Enrich với thông tin product + seller qua qrCode
    const qrCodeIds = [...new Set(data.map((l) => l.qrCodeId).filter(Boolean))] as string[];
    const qrCodes = qrCodeIds.length > 0
      ? await this.prisma.qrCode.findMany({
          where: { id: { in: qrCodeIds } },
          select: { id: true, productId: true, sellerId: true },
        })
      : [];
    const qrCodeMap = new Map(qrCodes.map((q) => [q.id, q]));

    const productIds = [...new Set(qrCodes.map((q) => q.productId))];
    const sellerIds = [...new Set(qrCodes.map((q) => q.sellerId))];

    const [products, sellers] = await Promise.all([
      productIds.length > 0
        ? this.prisma.product.findMany({
            where: { id: { in: productIds } },
            select: { id: true, name: true, brand: true },
          })
        : [],
      sellerIds.length > 0
        ? this.prisma.seller.findMany({
            where: { id: { in: sellerIds } },
            select: { id: true, displayName: true, code: true },
          })
        : [],
    ]);
    const productMap = new Map(products.map((p) => [p.id, p]));
    const sellerMap = new Map(sellers.map((s) => [s.id, s]));

    return {
      data: data.map((l) => {
        const qr = l.qrCodeId ? qrCodeMap.get(l.qrCodeId) : undefined;
        const product = qr ? productMap.get(qr.productId) : undefined;
        const seller = qr ? sellerMap.get(qr.sellerId) : undefined;
        return {
          id: l.id,
          publicCode: l.publicCode,
          result: l.result,
          qrStatus: l.qrStatus,
          ipAddress: l.ipAddress,
          ipHash: l.ipHash,
          userAgent: l.userAgent,
          userId: l.userId,
          riskScore: l.riskScore,
          location: l.gpsConsent && l.latitude != null && l.longitude != null
            ? { latitude: Number(l.latitude), longitude: Number(l.longitude) }
            : null,
          productId: qr?.productId ?? null,
          productName: product?.name ?? null,
          productBrand: product?.brand ?? null,
          sellerId: qr?.sellerId ?? null,
          sellerName: seller?.displayName ?? null,
          sellerCode: seller?.code ?? null,
          createdAt: l.createdAt.toISOString(),
        };
      }),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('verification-logs/:id')
  async getVerificationLogDetail(@Param('id') id: string) {
    const log = await this.prisma.scanLog.findUnique({
      where: { id },
      select: {
        id: true,
        qrCodeId: true,
        publicCode: true,
        result: true,
        qrStatus: true,
        ipAddress: true,
        ipHash: true,
        deviceFingerprintHash: true,
        userAgent: true,
        userId: true,
        riskScore: true,
        gpsConsent: true,
        latitude: true,
        longitude: true,
        metadata: true,
        createdAt: true,
      },
    });

    if (!log) throw new NotFoundException('Verification log not found');

    const [riskEvents, qrCode] = await Promise.all([
      this.prisma.scanRiskEvent.findMany({
        where: { scanLogId: id },
        select: {
          id: true,
          ruleCode: true,
          severity: true,
          message: true,
          status: true,
          metadata: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      log.qrCodeId
        ? this.prisma.qrCode.findUnique({
            where: { id: log.qrCodeId },
            select: { productId: true, sellerId: true, batchId: true, serialNo: true, status: true },
          })
        : null,
    ]);

    const [product, seller] = await Promise.all([
      qrCode ? this.prisma.product.findUnique({
        where: { id: qrCode.productId },
        select: { id: true, name: true, brand: true, publicRef: true },
      }) : null,
      qrCode ? this.prisma.seller.findUnique({
        where: { id: qrCode.sellerId },
        select: { id: true, displayName: true, code: true },
      }) : null,
    ]);

    return {
      id: log.id,
      publicCode: log.publicCode,
      result: log.result,
      qrStatus: log.qrStatus,
      ipAddress: log.ipAddress,
      ipHash: log.ipHash,
      deviceFingerprintHash: log.deviceFingerprintHash,
      userAgent: log.userAgent,
      userId: log.userId,
      riskScore: log.riskScore,
      location: log.gpsConsent && log.latitude != null && log.longitude != null
        ? { latitude: Number(log.latitude), longitude: Number(log.longitude) }
        : null,
      metadata: log.metadata,
      createdAt: log.createdAt.toISOString(),
      qrCode: qrCode ? {
        batchId: qrCode.batchId,
        serialNo: qrCode.serialNo,
        currentStatus: qrCode.status,
      } : null,
      product: product ? {
        id: product.id,
        name: product.name,
        brand: product.brand,
        publicRef: product.publicRef,
      } : null,
      seller: seller ? {
        id: seller.id,
        displayName: seller.displayName,
        code: seller.code,
      } : null,
      riskEvents,
    };
  }

  @Get('suspicious-alerts')
  async listSuspiciousAlerts(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const where: any = {};
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.scanRiskEvent.findMany({
        where,
        select: {
          id: true,
          ruleCode: true,
          severity: true,
          message: true,
          status: true,
          resolvedAt: true,
          resolvedById: true,
          resolutionNote: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanRiskEvent.count({ where }),
    ]);

    return {
      data: data.map((a) => ({
        id: a.id,
        ruleCode: a.ruleCode,
        severity: a.severity,
        message: a.message,
        status: a.status,
        resolvedAt: a.resolvedAt?.toISOString() ?? null,
        resolvedById: a.resolvedById,
        resolutionNote: a.resolutionNote,
        createdAt: a.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Patch('suspicious-alerts/:id/resolve')
  async resolveAlert(
    @Param('id') id: string,
    @Body() body: { status: 'RESOLVED' | 'DISMISSED'; note?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.prisma.scanRiskEvent.update({
      where: { id },
      data: {
        status: body.status,
        resolvedAt: new Date(),
        resolvedById: user.userId,
        resolutionNote: body.note ?? null,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      resolvedAt: updated.resolvedAt?.toISOString() ?? null,
      resolvedById: updated.resolvedById,
      resolutionNote: updated.resolutionNote,
    };
  }

  @Get('export')
  async exportSummary() {
    const [totalSellers, totalQrCodes, totalScans, openAlerts] = await Promise.all([
      this.prisma.seller.count(),
      this.prisma.qrCode.count(),
      this.prisma.scanLog.count(),
      this.prisma.scanRiskEvent.count({ where: { status: 'OPEN' } }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      summary: {
        totalSellers,
        totalQrCodes,
        totalScans,
        openAlerts,
      },
    };
  }
}
