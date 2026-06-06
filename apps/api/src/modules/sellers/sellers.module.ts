import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { ProductsModule } from '../products/products.module';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminSellerKycController } from './admin-seller-kyc.controller';
import { EKYC_PROVIDER, MockEKycProvider, VnptEKycProvider } from './ekyc.provider';
import { SellerQrController } from './seller-qr.controller';
import { SellersController } from './sellers.controller';
import { SellersService } from './sellers.service';
import { VnptSdkProxyController } from './vnpt-sdk-proxy.controller';
import { PdfGeneratorService } from './services/pdf-generator.service';

@Module({
  imports: [QrCoreModule, ProductsModule],
  controllers: [SellersController, AdminSellerKycController, SellerQrController, VnptSdkProxyController],
  providers: [
    SellersService,
    PdfGeneratorService,
    AdminGuard,
    {
      provide: EKYC_PROVIDER,
      useFactory: () => (process.env.VNPT_EKYC_ENABLED === 'true' ? new VnptEKycProvider() : new MockEKycProvider())
    }
  ],
  exports: [SellersService]
})
export class SellersModule {}
