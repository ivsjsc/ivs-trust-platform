import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { ComplianceService } from './compliance.service';

@Controller('/v1/admin/compliance')
@UseGuards(AdminGuard)
export class AdminComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @Get('qr-batches/:id/trace')
  async getQrBatchTrace(@Param('id') id: string, @Req() request: Request) {
    return this.complianceService.getQrBatchTrace({
      id,
      actorId: getAdminActorId(request)
    });
  }

  @Get('print-jobs/:id/audit')
  async getPrintJobAudit(@Param('id') id: string, @Query() query: any, @Req() request: Request) {
    return this.complianceService.getPrintJobAudit({
      id,
      query,
      actorId: getAdminActorId(request)
    });
  }

  @Get('qr-codes/:publicCode/trace')
  async getQrCodeTrace(@Param('publicCode') publicCode: string, @Req() request: Request) {
    return this.complianceService.getQrCodeTrace({
      publicCode,
      actorId: getAdminActorId(request)
    });
  }

  @Get('sellers/:sellerId/qr-summary')
  async getSellerQrSummary(@Param('sellerId') sellerId: string, @Req() request: Request) {
    return this.complianceService.getSellerQrSummary({
      sellerId,
      actorId: getAdminActorId(request)
    });
  }

  @Get('products/:productId/qr-summary')
  async getProductQrSummary(@Param('productId') productId: string, @Req() request: Request) {
    return this.complianceService.getProductQrSummary({
      productId,
      actorId: getAdminActorId(request)
    });
  }
}
