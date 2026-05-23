import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminPrintJobsController } from './admin-print-jobs.controller';
import { AdminPrintTemplatesController } from './admin-print-templates.controller';
import { AdminPrinterDevicesController } from './admin-printer-devices.controller';
import { MockPrintExportGenerator } from './print-export.generator';
import { PRINT_EXPORT_GENERATOR, QrPrintingService } from './qr-printing.service';

@Module({
  imports: [QrCoreModule],
  controllers: [AdminPrintTemplatesController, AdminPrinterDevicesController, AdminPrintJobsController],
  providers: [
    QrPrintingService,
    AdminGuard,
    {
      provide: PRINT_EXPORT_GENERATOR,
      useClass: MockPrintExportGenerator
    }
  ],
  exports: [QrPrintingService]
})
export class QrPrintingModule {}
