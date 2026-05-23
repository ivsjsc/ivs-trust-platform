import { Module } from '@nestjs/common';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminQrBatchController } from './admin-qr-batch.controller';
import { AdminGuard } from './admin.guard';

@Module({
  imports: [QrCoreModule],
  controllers: [AdminQrBatchController],
  providers: [AdminGuard]
})
export class AdminModule {}
