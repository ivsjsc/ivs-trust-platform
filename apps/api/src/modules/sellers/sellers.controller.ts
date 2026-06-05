import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { getActorId, getOptionalSellerId } from '../common/request-context';
import { SellersService } from './sellers.service';

@Controller('/v1/sellers')
export class SellersController {
  constructor(private readonly sellersService: SellersService) {}

  @Post('register')
  async register(@Body() body: any, @Req() request: Request) {
    return this.sellersService.register({
      ownerUserId: getActorId(request),
      code: body.code,
      displayName: body.displayName,
      profile: body.profile
    });
  }

  @Get('me')
  async getMe(@Req() request: Request) {
    return this.sellersService.getMe({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request)
    });
  }

  @Patch('me/profile')
  async updateProfile(@Body() body: any, @Req() request: Request) {
    return this.sellersService.updateProfile({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      profile: body
    });
  }

  @Post('me/kyc/submit')
  async submitKyc(@Body() body: any, @Req() request: Request) {
    return this.sellersService.submitKyc({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      documents: body.documents
    });
  }

  @Get('me/kyc')
  async getKyc(@Req() request: Request) {
    return this.sellersService.getKyc({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request)
    });
  }

  @Post('me/kyc/vnpt/session')
  async createVnptKycSession(@Req() request: Request) {
    return this.sellersService.createVnptKycSession({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request)
    });
  }

  @Post('me/kyc/vnpt/result')
  async submitVnptKycResult(@Body() body: any, @Req() request: Request) {
    return this.sellersService.submitVnptKycResult({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request),
      sessionId: body.sessionId,
      result: body.result
    });
  }

  @Get('me/kyc/status')
  async getKycStatus(@Req() request: Request) {
    return this.sellersService.getKycStatus({
      ownerUserId: getActorId(request),
      sellerId: getOptionalSellerId(request)
    });
  }
}
