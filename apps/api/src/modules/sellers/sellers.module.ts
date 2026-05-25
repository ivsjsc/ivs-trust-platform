import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminSellerKycController } from './admin-seller-kyc.controller';
import { EKYC_PROVIDER, MockEKycProvider } from './ekyc.provider';
import { SellerQrController } from './seller-qr.controller';
import { SellersController } from './sellers.controller';
import { SellersService } from './sellers.service';

@Module({
  imports: [QrCoreModule],
  controllers: [SellersController, AdminSellerKycController, SellerQrController],
  providers: [
    SellersService,
    AdminGuard,
    {
      provide: EKYC_PROVIDER,
      useClass: MockEKycProvider
    }
  ],
  exports: [SellersService]
})
export class SellersModule {}
