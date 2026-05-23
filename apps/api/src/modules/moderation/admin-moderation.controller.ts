import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { ModerationService } from './moderation.service';

@Controller('/v1/admin/moderation/cases')
@UseGuards(AdminGuard)
export class AdminModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get()
  async list() {
    return this.moderationService.listCases();
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.moderationService.getCase(id);
  }

  @Post(':id/ai-screen')
  async aiScreen(@Param('id') id: string, @Req() request: Request) {
    return this.moderationService.aiScreen({ caseId: id, actorId: getAdminActorId(request) });
  }

  @Post(':id/moderator-approve')
  async moderatorApprove(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.moderationService.moderatorApprove({
      caseId: id,
      actorId: getAdminActorId(request),
      reason: body.reason
    });
  }

  @Post(':id/moderator-reject')
  async moderatorReject(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.moderationService.moderatorReject({
      caseId: id,
      actorId: getAdminActorId(request),
      reason: body.reason,
      needMoreInfo: body.needMoreInfo
    });
  }

  @Post(':id/expert-approve')
  async expertApprove(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.moderationService.expertApprove({
      caseId: id,
      actorId: getAdminActorId(request),
      reason: body.reason
    });
  }

  @Post(':id/expert-reject')
  async expertReject(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.moderationService.expertReject({
      caseId: id,
      actorId: getAdminActorId(request),
      reason: body.reason,
      needMoreInfo: body.needMoreInfo
    });
  }

  @Post(':id/request-more-info')
  async requestMoreInfo(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.moderationService.requestMoreInfo({
      caseId: id,
      actorId: getAdminActorId(request),
      reason: body.reason
    });
  }
}
