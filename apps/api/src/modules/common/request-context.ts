import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '@ivs/auth-core';

export function getAuthenticatedUser(request: Request): AuthenticatedUser {
  const user = (request as any).user as AuthenticatedUser | undefined;
  if (user) return user;
  throw new UnauthorizedException('Authenticated user is required');
}

export function getActorId(request: Request): string {
  const user = (request as any).user as AuthenticatedUser | undefined;
  if (user) return user.userId;

  if (process.env.ALLOW_INSECURE_AUTH_HEADERS === 'true' && process.env.NODE_ENV !== 'production') {
    const headerUid = request.header('x-user-id');
    if (headerUid) return headerUid;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new UnauthorizedException('Authenticated user is required');
  }

  return 'user:local-dev';
}

export function getOptionalSellerId(request: Request): string | undefined {
  const user = (request as any).user as AuthenticatedUser | undefined;
  if (user?.sellerId) return user.sellerId;

  if (process.env.ALLOW_INSECURE_AUTH_HEADERS === 'true' && process.env.NODE_ENV !== 'production') {
    return request.header('x-seller-id') ?? undefined;
  }

  return undefined;
}

export function getAdminActorId(request: Request): string {
  const user = (request as any).user as AuthenticatedUser | undefined;
  if (user) return user.userId;

  if (process.env.ALLOW_INSECURE_AUTH_HEADERS === 'true' && process.env.NODE_ENV !== 'production') {
    const actorId = request.header('x-admin-user-id');
    if (actorId) return actorId;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new UnauthorizedException('Authenticated admin user is required');
  }

  return 'admin:local-dev';
}
