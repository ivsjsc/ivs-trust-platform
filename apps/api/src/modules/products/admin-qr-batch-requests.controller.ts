import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../admin/admin.guard';
import { getAdminActorId } from '../common/request-context';
import { ProductsService } from './products.service';

@Controller('/v1/admin/qr-batch-requests')
@UseGuards(AdminGuard)
export class AdminQrBatchRequestsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  async list() {
    return this.productsService.listQrBatchRequests();
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.productsService.getQrBatchRequest(id);
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @Req() request: Request) {
    return this.productsService.approveQrBatchRequest({
      id,
      actorId: getAdminActorId(request)
    });
  }

  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: any, @Req() request: Request) {
    return this.productsService.rejectQrBatchRequest({
      id,
      actorId: getAdminActorId(request),
      reason: body.reason
    });
  }
}
