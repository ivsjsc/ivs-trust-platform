import { Module } from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { ProductsModule } from '../products/products.module';
import { QrCoreModule } from '../qr-core/qr-core.module';
import { AdminModerationController } from './admin-moderation.controller';
import { MockAivyAiModerationProvider } from './aivy-ai-moderation.provider';
import { ModerationService } from './moderation.service';

@Module({
  imports: [QrCoreModule, ProductsModule],
  controllers: [AdminModerationController],
  providers: [
    ModerationService,
    AdminGuard,
    {
      provide: 'AIVY_AI_MODERATION_PROVIDER',
      useClass: MockAivyAiModerationProvider
    }
  ],
  exports: [ModerationService]
})
export class ModerationModule {}
