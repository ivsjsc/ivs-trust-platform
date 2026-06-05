import { Module } from '@nestjs/common';
import { SellersModule } from '../sellers/sellers.module';
import { VnptEkycWebhookController } from './vnpt-ekyc-webhook.controller';

@Module({
  imports: [SellersModule],
  controllers: [VnptEkycWebhookController]
})
export class WebhookModule {}
