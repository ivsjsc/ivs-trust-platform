import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { InternalVnptKeyGuard } from './internal-vnpt-key.guard';
import { InternalVnptSmokeController } from './internal-vnpt-smoke.controller';

describe('InternalVnptKeyGuard', () => {
  const originalEnv = process.env;
  const guard = new InternalVnptKeyGuard();

  afterEach(() => {
    process.env = originalEnv;
  });

  function makeContext(headers: Record<string, string | undefined> = {}): ExecutionContext {
    const request = {
      header: (name: string) => headers[name.toLowerCase()]
    };

    return {
      switchToHttp: () => ({ getRequest: () => request })
    } as unknown as ExecutionContext;
  }

  it('rejects missing internal key', () => {
    process.env = { ...originalEnv, INTERNAL_SYNC_KEY: 'internal-secret' };

    expect(() => guard.canActivate(makeContext())).toThrow(ForbiddenException);
  });

  it('allows either supported internal key header', () => {
    process.env = { ...originalEnv, INTERNAL_SYNC_KEY: 'internal-secret' };

    expect(guard.canActivate(makeContext({ 'x-internal-sync-key': 'internal-secret' }))).toBe(true);
    expect(guard.canActivate(makeContext({ 'x-internal-key': 'internal-secret' }))).toBe(true);
  });
});

describe('InternalVnptSmokeController', () => {
  const callOfficialApi = jest.fn();

  beforeEach(() => {
    callOfficialApi.mockReset();
    callOfficialApi.mockResolvedValue({
      code: '00',
      data: { id: 'sensitive-ocr-data' },
      secretEcho: 'test-token-key'
    });
  });

  function buildController(): InternalVnptSmokeController {
    return new InternalVnptSmokeController({ callOfficialApi } as any);
  }

  it('rejects missing image', async () => {
    await expect(buildController().smokeOcrIdFront({})).rejects.toBeInstanceOf(BadRequestException);
    expect(callOfficialApi).not.toHaveBeenCalled();
  });

  it('calls VnptEKycProvider.callOfficialApi with OCR ID-front path', async () => {
    await buildController().smokeOcrIdFront({
      image: 'data:image/jpeg;base64,base64-image',
      extra: { requestId: 'smoke-1' }
    });

    expect(callOfficialApi).toHaveBeenCalledWith('/ai/v1/ocr/id/front', {
      requestId: 'smoke-1',
      image: 'base64-image'
    });
  });

  it('response does not include raw image, OCR payload, or secret values', async () => {
    const result = await buildController().smokeOcrIdFront({
      image: 'raw-base64-image',
      extra: { token: 'caller-field' }
    });
    const serialized = JSON.stringify(result);

    expect(result).toMatchObject({
      provider: 'vnpt',
      endpoint: '/ai/v1/ocr/id/front',
      success: true,
      rawResponseRedacted: true,
      summary: {
        hasData: true,
        topLevelKeys: ['code', 'data', 'secretEcho']
      }
    });
    expect(serialized).not.toContain('raw-base64-image');
    expect(serialized).not.toContain('sensitive-ocr-data');
    expect(serialized).not.toContain('test-token-key');
    expect(serialized).not.toContain('caller-field');
  });
});
