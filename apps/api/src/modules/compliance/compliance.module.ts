import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminComplianceController } from './admin-compliance.controller';
import { ComplianceService } from './compliance.service';

@Module({
  imports: [QrCoreModule],
  controllers: [AdminComplianceController],
  providers: [ComplianceService, AdminGuard]
})
export class ComplianceModule {}
