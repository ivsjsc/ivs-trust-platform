import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminQrBatchRequestsController } from './admin-qr-batch-requests.controller';
import { InternalKeyGuard } from './internal-key.guard';
import { InternalSyncController } from './internal-sync.controller';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [QrCoreModule],
  controllers: [ProductsController, AdminQrBatchRequestsController, InternalSyncController],
  providers: [ProductsService, AdminGuard, InternalKeyGuard],
  exports: [ProductsService]
})
export class ProductsModule {}
