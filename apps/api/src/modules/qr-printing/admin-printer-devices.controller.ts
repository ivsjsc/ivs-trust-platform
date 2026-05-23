import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { QrPrintingService } from './qr-printing.service';

@Controller('/v1/admin/printer-devices')
@UseGuards(AdminGuard)
export class AdminPrinterDevicesController {
  constructor(private readonly qrPrintingService: QrPrintingService) {}

  @Post()
  async create(@Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.createPrinterDevice({
      actorId: getAdminActorId(request),
      body
    });
  }

  @Get()
  async list(@Query() query: any) {
    return this.qrPrintingService.listPrinterDevices(query);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.qrPrintingService.getPrinterDevice(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.qrPrintingService.updatePrinterDevice({
      id,
      actorId: getAdminActorId(request),
      body
    });
  }

  @Post(':id/revoke')
  async revoke(@Param('id') id: string, @Req() request: Request) {
    return this.qrPrintingService.revokePrinterDevice({
      id,
      actorId: getAdminActorId(request)
    });
  }
}
