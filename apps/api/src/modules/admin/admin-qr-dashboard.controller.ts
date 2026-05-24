import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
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
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const [data, total] = await Promise.all([
      this.prisma.scanLog.findMany({
        select: {
          id: true,
          publicCode: true,
          result: true,
          ipHash: true,
          userAgent: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanLog.count(),
    ]);

    return {
      data: data.map((l) => ({
        id: l.id,
        publicCode: l.publicCode,
        result: l.result,
        ipHash: l.ipHash,
        userAgent: l.userAgent,
        createdAt: l.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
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
