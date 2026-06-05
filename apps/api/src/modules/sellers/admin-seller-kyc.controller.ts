import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { KycStatus } from '@ivs/shared-types';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { SellersService } from './sellers.service';

@Controller('/v1/admin/seller-kyc')
@UseGuards(AdminGuard)
export class AdminSellerKycController {
  constructor(private readonly sellersService: SellersService) {}

  @Post(':caseId/approve')
  async approve(@Param('caseId') caseId: string, @Body() body: any, @Req() request: Request) {
    return this.sellersService.adminDecision({
      caseId,
      actorId: getAdminActorId(request),
      toStatus: KycStatus.APPROVED,
      decision: 'APPROVE',
      reason: body.reason
    });
  }

  @Post(':caseId/reject')
  async reject(@Param('caseId') caseId: string, @Body() body: any, @Req() request: Request) {
    return this.sellersService.adminDecision({
      caseId,
      actorId: getAdminActorId(request),
      toStatus: KycStatus.REJECTED,
      decision: 'REJECT',
      reason: body.reason
    });
  }

  @Post(':caseId/request-more-info')
  async requestMoreInfo(@Param('caseId') caseId: string, @Body() body: any, @Req() request: Request) {
    return this.sellersService.adminDecision({
      caseId,
      actorId: getAdminActorId(request),
      toStatus: KycStatus.NEED_MORE_INFO,
      decision: 'REQUEST_MORE_INFO',
      reason: body.reason
    });
  }

  @Post(':caseId/suspend')
  async suspend(@Param('caseId') caseId: string, @Body() body: any, @Req() request: Request) {
    return this.sellersService.adminDecision({
      caseId,
      actorId: getAdminActorId(request),
      toStatus: KycStatus.SUSPENDED,
      decision: 'SUSPEND',
      reason: body.reason
    });
  }

  @Get('sellers/:sellerId')
  async getSellerKyc(@Param('sellerId') sellerId: string, @Req() request: Request) {
    return this.sellersService.adminGetSellerKyc({
      sellerId,
      actorId: getAdminActorId(request)
    });
  }
}
