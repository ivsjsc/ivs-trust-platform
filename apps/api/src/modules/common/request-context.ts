import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

export function getActorId(request: Request): string {
  const actorId = request.header('x-user-id');

  if (actorId) {
    return actorId;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new UnauthorizedException('Authenticated user is required');
  }

  return 'user:local-dev';
}

export function getOptionalSellerId(request: Request): string | undefined {
  return request.header('x-seller-id') ?? undefined;
}

export function getAdminActorId(request: Request): string {
  const actorId = request.header('x-admin-user-id');

  if (actorId) {
    return actorId;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new UnauthorizedException('Authenticated admin user is required');
  }

  return 'admin:local-dev';
}
