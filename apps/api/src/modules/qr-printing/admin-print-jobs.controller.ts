import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { QrPrintingService } from './qr-printing.service';

@Controller('/v1/admin/print-jobs')
@UseGuards(AdminGuard)
export class AdminPrintJobsController {
  constructor(private readonly qrPrintingService: QrPrintingService) {}

  @Post()
  async create(@Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.createPrintJob({
      actorId: getAdminActorId(request),
      body
    });
  }

  @Get()
  async list(@Query() query: any) {
    return this.qrPrintingService.listPrintJobs(query);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.qrPrintingService.getPrintJob(id);
  }

  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.submitPrintJob(id, getAdminActorId(request));
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.approvePrintJob(id, getAdminActorId(request));
  }

  @Post(':id/export')
  async export(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.exportPrintJob({
      id,
      actorId: getAdminActorId(request),
      format: body?.format
    });
  }

  @Post(':id/mark-printing')
  async markPrinting(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.markPrintJobPrinting(id, getAdminActorId(request));
  }

  @Post(':id/mark-printed')
  async markPrinted(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.markPrintJobPrinted(id, getAdminActorId(request));
  }

  @Post(':id/fail')
  async fail(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.failPrintJob({
      id,
      actorId: getAdminActorId(request),
      reason: body?.reason
    });
  }

  @Post(':id/cancel')
  async cancel(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.cancelPrintJob({
      id,
      actorId: getAdminActorId(request)
    });
  }

  @Post(':id/void')
  async void(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.voidPrintJob({
      id,
      actorId: getAdminActorId(request)
    });
  }

  @Post(':id/activate')
  async activate(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.activatePrintJob(id, getAdminActorId(request));
  }
}
