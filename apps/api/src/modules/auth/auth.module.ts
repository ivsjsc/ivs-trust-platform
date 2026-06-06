import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  FIREBASE_ADMIN_APP,
  FirebaseAdminProvider,
  FirebaseAuthGuard,
  RolesGuard,
  USER_RESOLVER,
} from '@ivs/auth-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const userResolverProvider = {
  provide: USER_RESOLVER,
  useFactory: (prisma: PrismaService) => {
    return async (firebaseUid: string) => {
      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { firebaseUid },
            { id: firebaseUid },
          ],
        },
      });
      if (!user) return null;

      const userRoles = await prisma.userRole.findMany({
        where: { userId: user.id },
      });

      const roleIds = userRoles.map((ur) => ur.roleId);
      const roles =
        roleIds.length > 0
          ? await prisma.role.findMany({ where: { id: { in: roleIds } } })
          : [];
      const roleCodes = roles.map((r) => r.code);

      // Resolve seller if it belongs to the authenticated user and is not REJECTED/SUSPENDED
      // Do NOT require status = ACTIVE just to resolve sellerId
      // Move ACTIVE permission checks into specific business actions
      const seller = await prisma.seller.findFirst({
        where: {
          ownerUserId: user.id,
          status: {
            notIn: ['REJECTED', 'SUSPENDED'],
          },
        },
      });

      return {
        userId: user.id,
        email: user.email,
        roles: roleCodes,
        sellerId: seller?.id,
      };
    };
  },
  inject: [PrismaService],
};

@Global()
@Module({
  providers: [
    FirebaseAdminProvider,
    userResolverProvider,
    FirebaseAuthGuard,
    RolesGuard,
    { provide: APP_GUARD, useExisting: FirebaseAuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
  ],
  exports: [
    FIREBASE_ADMIN_APP,
    USER_RESOLVER,
    FirebaseAuthGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
