import {
  BadGatewayException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  Res,
  UnauthorizedException
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getActorId, getOptionalSellerId } from '../common/request-context';
import { SellersService } from './sellers.service';
import { VNPT_OFFICIAL_API_PATHS, VnptOfficialApiPath } from './ekyc.provider';

@Controller('/v1/sellers/me/kyc/vnpt/sdk-proxy')
export class VnptSdkProxyController {
  constructor(private readonly sellersService: SellersService) {}

  @Post('/*')
  async proxyRequest(@Req() request: Request, @Res() response: Response) {
    const actorId = getActorId(request);
    const sellerId = getOptionalSellerId(request);

    if (!sellerId) {
      throw new ForbiddenException('Seller identity required for VNPT SDK proxy');
    }

    // Validate seller ownership
    await this.sellersService.validateSellerOwnership({
      ownerUserId: actorId,
      sellerId
    });

    // Extract the VNPT API path from the wildcard route
    const wildcardPath = request.params[0] || '';
    const vnptPath = `/${wildcardPath.replace(/^\/+/, '')}` as VnptOfficialApiPath;

    // Security: Only allow known VNPT SDK endpoints
    if (!VNPT_OFFICIAL_API_PATHS.includes(vnptPath)) {
      throw new ForbiddenException(`VNPT SDK proxy does not allow path: ${vnptPath}`);
    }

    // Forward request to VNPT API via provider
    try {
      const result = await this.sellersService.proxyVnptSdkRequest(vnptPath, request);
      
      // Return VNPT response as-is (SDK expects specific format)
      response.status(200).json(result);
    } catch (error) {
      // Sanitize error - never expose VNPT internal details to frontend
      if (error instanceof BadGatewayException) {
        throw error;
      }
      throw new BadGatewayException({
        message: 'VNPT SDK proxy request failed',
        endpoint: vnptPath
      });
    }
  }
}
