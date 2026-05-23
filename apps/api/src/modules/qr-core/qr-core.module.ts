import { Module } from '@nestjs/common';
import { InMemoryAuditLogger } from '@ivs/audit-core';
import {
  EnvHmacKeyProvider,
  InMemoryQrRepository,
  MockBlockchainAnchoringAdapter,
  QrCoreService
} from '@ivs/qr-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ScanModule } from '../scan/scan.module';
import { PrismaAuditLogRepository } from '../audit-log/audit-log.repository';
import { AUDIT_LOGGER, HMAC_KEY_PROVIDER, QR_CORE_SERVICE, QR_REPOSITORY } from './qr-core.tokens';
import { PrismaAuditLogger } from './prisma-audit.logger';
import { PrismaQrRepository } from './prisma-qr.repository';
import { VerifyController } from './verify.controller';
import { RedisRateLimitService } from './redis-rate-limit.service';
import { VerifyRateLimitGuard } from './verify-rate-limit.guard';

@Module({
  imports: [ScanModule],
  controllers: [VerifyController],
  providers: [
    RedisRateLimitService,
    VerifyRateLimitGuard,
    {
      provide: HMAC_KEY_PROVIDER,
      useFactory: () => new EnvHmacKeyProvider()
    },
    {
      provide: QR_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        process.env.USE_IN_MEMORY_REPOSITORIES === 'true' ? new InMemoryQrRepository() : new PrismaQrRepository(prisma),
      inject: [PrismaService]
    },
    {
      provide: AUDIT_LOGGER,
      useFactory: (prisma: PrismaService) =>
        process.env.USE_IN_MEMORY_REPOSITORIES === 'true'
          ? new InMemoryAuditLogger()
          : new PrismaAuditLogger(new PrismaAuditLogRepository(prisma)),
      inject: [PrismaService]
    },
    {
      provide: QR_CORE_SERVICE,
      useFactory: (repository, keyProvider, auditLogger) =>
        new QrCoreService(repository, keyProvider, auditLogger, new MockBlockchainAnchoringAdapter()),
      inject: [QR_REPOSITORY, HMAC_KEY_PROVIDER, AUDIT_LOGGER]
    }
  ],
  exports: [QR_CORE_SERVICE, QR_REPOSITORY, AUDIT_LOGGER]
})
export class QrCoreModule {}
