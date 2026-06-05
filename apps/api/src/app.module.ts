import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './modules/admin/admin.module';
import { AuditLogModule } from './modules/audit-log/audit-log.module';
import { AuthModule } from './modules/auth/auth.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { EscrowModule } from './modules/escrow/escrow.module';
import { FraudModule } from './modules/fraud/fraud.module';
import { HealthModule } from './modules/health/health.module';
import { InternalVnptModule } from './modules/internal-vnpt/internal-vnpt.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ProductsModule } from './modules/products/products.module';
import { QrCoreModule } from './modules/qr-core/qr-core.module';
import { QrPrintingModule } from './modules/qr-printing/qr-printing.module';
import { ScanModule } from './modules/scan/scan.module';
import { SellersModule } from './modules/sellers/sellers.module';
import { UsersModule } from './modules/users/users.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HealthModule,
    InternalVnptModule,
    UsersModule,
    SellersModule,
    ProductsModule,
    ModerationModule,
    QrCoreModule,
    QrPrintingModule,
    ComplianceModule,
    ScanModule,
    FraudModule,
    AuditLogModule,
    OrdersModule,
    EscrowModule,
    WebhookModule,
    AdminModule
  ]
})
export class AppModule {}
