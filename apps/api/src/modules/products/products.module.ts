import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminQrBatchRequestsController } from './admin-qr-batch-requests.controller';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [QrCoreModule],
  controllers: [ProductsController, AdminQrBatchRequestsController],
  providers: [ProductsService, AdminGuard],
  exports: [ProductsService]
})
export class ProductsModule {}
