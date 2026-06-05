import { Body, Controller, Post, Req } from '@nestjs/common';
import { Public } from '@ivs/auth-core';
import type { Request } from 'express';
import { SellersService } from '../sellers/sellers.service';

@Controller('/v1/webhooks/vnpt')
export class VnptEkycWebhookController {
  constructor(private readonly sellersService: SellersService) {}

  @Public()
  @Post('ekyc')
  async handleEkyc(@Body() body: unknown, @Req() request: Request) {
    return this.sellersService.handleVnptWebhook({
      payload: body,
      payloadText: JSON.stringify(body ?? {}),
      signature: request.header('x-vnpt-signature') ?? request.header('x-signature') ?? undefined
    });
  }
}
