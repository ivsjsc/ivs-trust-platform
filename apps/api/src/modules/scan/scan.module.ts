import { Module } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AntiCloneScanCounterService } from './anti-clone-scan-counter.service';
import { ScanFrequencyAnomalyService } from './scan-frequency-anomaly.service';
import { InMemoryScanLogRepository, PrismaScanLogRepository, SCAN_LOG_REPOSITORY } from './scan.repository';
import { ScanService } from './scan.service';

@Module({
  providers: [
    AntiCloneScanCounterService,
    ScanService,
    ScanFrequencyAnomalyService,
    {
      provide: SCAN_LOG_REPOSITORY,
      useFactory: (prisma: PrismaService) =>
        process.env.USE_IN_MEMORY_REPOSITORIES === 'true'
          ? new InMemoryScanLogRepository()
          : new PrismaScanLogRepository(prisma),
      inject: [PrismaService]
    }
  ],
  exports: [AntiCloneScanCounterService, ScanService, ScanFrequencyAnomalyService, SCAN_LOG_REPOSITORY]
})
export class ScanModule {}
