import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@ivs/auth-core';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    const isAdmin = user.roles.some(
      (role) => role === 'OWNER' || role === 'ADMIN',
    );

    if (!isAdmin) {
      throw new ForbiddenException('OWNER or ADMIN role required');
    }

    return true;
  }
}
