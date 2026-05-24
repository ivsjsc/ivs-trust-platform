import { Controller, Get } from '@nestjs/common';
import { Public } from '@ivs/auth-core';

@Controller()
@Public()
export class HealthController {
  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
