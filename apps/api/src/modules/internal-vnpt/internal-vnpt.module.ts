import { Module } from '@nestjs/common';
import { VnptEKycProvider } from '../sellers/ekyc.provider';
import { InternalVnptKeyGuard } from './internal-vnpt-key.guard';
import { InternalVnptSmokeController } from './internal-vnpt-smoke.controller';

@Module({
  controllers: [InternalVnptSmokeController],
  providers: [InternalVnptKeyGuard, VnptEKycProvider]
})
export class InternalVnptModule {}
