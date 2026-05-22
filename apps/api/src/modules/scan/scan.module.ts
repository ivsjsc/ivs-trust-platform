import { Module } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { InMemoryScanLogRepository, PrismaScanLogRepository, SCAN_LOG_REPOSITORY } from './scan.repository';
import { ScanService } from './scan.service';

@Module({
  providers: [
    ScanService,
    {
      provide: SCAN_LOG_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        process.env.USE_IN_MEMORY_REPOSITORIES === 'true'
          ? new InMemoryScanLogRepository()
          : new PrismaScanLogRepository(prisma),
      inject: [PrismaService]
    }
  ],
  exports: [ScanService, SCAN_LOG_REPOSITORY]
})
export class ScanModule {}
