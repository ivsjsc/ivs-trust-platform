import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminSellerKycController } from './admin-seller-kyc.controller';
import { MockEKycProvider } from './ekyc.provider';
import { SellersController } from './sellers.controller';
import { SellersService } from './sellers.service';

@Module({
  imports: [QrCoreModule],
  controllers: [SellersController, AdminSellerKycController],
  providers: [
    SellersService,
    AdminGuard,
    {
      provide: 'EKYC_PROVIDER',
      useClass: MockEKycProvider
    }
  ],
  exports: [SellersService]
})
export class SellersModule {}
