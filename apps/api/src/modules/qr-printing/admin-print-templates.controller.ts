import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { QrPrintingService } from './qr-printing.service';

@Controller('/v1/admin/print-templates')
@UseGuards(AdminGuard)
export class AdminPrintTemplatesController {
  constructor(private readonly qrPrintingService: QrPrintingService) {}

  @Post()
  async create(@Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.createPrintTemplate({
      actorId: getAdminActorId(request),
      body
    });
  }

  @Get()
  async list(@Query() query: any) {
    return this.qrPrintingService.listPrintTemplates(query);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.qrPrintingService.getPrintTemplate(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.updatePrintTemplate({
      id,
      actorId: getAdminActorId(request),
      body
    });
  }

  @Post(':id/archive')
  async archive(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.archivePrintTemplate({
      id,
      actorId: getAdminActorId(request)
    });
  }
}
