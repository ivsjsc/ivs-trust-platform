import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Request } from 'express';
import { FIREBASE_ADMIN_APP } from './firebase-admin.provider';
import { PUBLIC_ROUTE_KEY } from './decorators';
import type { AuthenticatedUser } from './types';

export const USER_RESOLVER = Symbol('USER_RESOLVER');

export type UserResolver = (firebaseUid: string) => Promise<{
  userId: string;
  email: string;
  roles: string[];
  sellerId?: string;
} | null>;

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    @Inject(FIREBASE_ADMIN_APP) private readonly firebaseApp: App,
    @Inject(USER_RESOLVER) private readonly resolveUser: UserResolver,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();

    const allowInsecure =
      process.env.ALLOW_INSECURE_AUTH_HEADERS === 'true' &&
      process.env.NODE_ENV !== 'production';

    if (allowInsecure) {
      const headerUid = request.header('x-user-id');
      if (headerUid) {
        const user = await this.resolveUser(headerUid);
        if (user) {
          (request as any).user = {
            userId: user.userId,
            firebaseUid: headerUid,
            email: user.email,
            roles: user.roles,
            sellerId: user.sellerId,
          } satisfies AuthenticatedUser;
          return true;
        }
      }
    }

    const authHeader = request.header('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    const idToken = authHeader.slice(7);
    try {
      const decoded = await getAuth(this.firebaseApp).verifyIdToken(idToken);
      const user = await this.resolveUser(decoded.uid);
      if (!user) {
        throw new UnauthorizedException('User not registered in platform');
      }

      (request as any).user = {
        userId: user.userId,
        firebaseUid: decoded.uid,
        email: user.email || decoded.email || '',
        roles: user.roles,
        sellerId: user.sellerId,
      } satisfies AuthenticatedUser;

      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired Firebase token');
    }
  }
}
