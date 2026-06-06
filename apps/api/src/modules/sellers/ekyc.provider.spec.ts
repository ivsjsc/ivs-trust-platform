import { VnptEKycProvider } from './ekyc.provider';

describe('VnptEKycProvider', () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      VNPT_EKYC_API_BASE_URL: 'https://api.idg.vnpt.vn/',
      VNPT_EKYC_TOKEN_ID: 'test-token-id',
      VNPT_EKYC_TOKEN_KEY: 'test-token-key',
      VNPT_EKYC_ACCESS_TOKEN: 'test-access-token'
    };
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
  });

  it('returns sdkConfig with backendUrl but without tokenId/tokenKey/accessToken when SDK_WEB_ENABLED=true', async () => {
    process.env.VNPT_EKYC_SDK_WEB_ENABLED = 'true';
    process.env.IVS_API_PUBLIC_URL = 'https://api.acfmart.vn';

    const session = await new VnptEKycProvider().createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      legalName: 'Seller Co',
      taxCode: 'tax-code',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });

    expect(session.sdkAvailable).toBe(true);
    expect(session.sdkConfig).toBeDefined();
    expect(session.sdkConfig!.backendUrl).toBe('https://api.acfmart.vn/v1/sellers/me/kyc/vnpt/sdk-proxy');
    expect((session.sdkConfig as any).tokenId).toBeUndefined();
    expect((session.sdkConfig as any).tokenKey).toBeUndefined();
    expect((session.sdkConfig as any).accessToken).toBeUndefined();
    expect(JSON.stringify(session)).not.toContain('test-token-key');
    expect(JSON.stringify(session)).not.toContain('test-access-token');
    expect(JSON.stringify(session)).not.toContain('test-token-id');
  });

  it('marks Seller Center session orchestration unavailable without calling VNPT /auth/token or /sessions', async () => {
    const session = await new VnptEKycProvider().createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      legalName: 'Seller Co',
      taxCode: 'tax-code',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(session).toMatchObject({
      provider: 'vnpt',
      sessionId: 'ivs-vnpt-orchestration-case-1',
      providerReference: 'ivs-vnpt-orchestration-case-1',
      sdkAvailable: false,
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: 'ivs-vnpt-orchestration-case-1'
      }
    });
    expect(session.sessionUrl).toBeUndefined();
    expect(session.unavailableReason).toContain('not SDK-Web /sessions');
    expect(JSON.stringify(session)).not.toContain('test-token-key');
    expect(JSON.stringify(session)).not.toContain('test-access-token');
  });

  it('calls official VNPT API paths with the documented auth headers', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ code: '00', data: { ok: true } })
    } as Response);

    const response = await new VnptEKycProvider().callOfficialApi('/ai/v1/ocr/id/front', {
      img: 'base64-image'
    });

    expect(response).toEqual({ code: '00', data: { ok: true } });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.idg.vnpt.vn/ai/v1/ocr/id/front',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-access-token',
          'Token-id': 'test-token-id',
          'Token-key': 'test-token-key'
        }),
        body: JSON.stringify({ img: 'base64-image' })
      })
    );
  });

  it('does not include VNPT token secrets in official API error output', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: 'Token-key test-token-key Authorization Bearer test-access-token'
      })
    } as Response);

    let serializedError = '';
    try {
      await new VnptEKycProvider().callOfficialApi('/ai/v1/classify/id', {
        img: 'base64-image'
      });
    } catch (error) {
      expect(error).toMatchObject({
        response: expect.objectContaining({
          message: 'VNPT eKYC official API call failed',
          provider: 'vnpt',
          endpoint: '/ai/v1/classify/id',
          statusCode: 401
        })
      });
      serializedError = JSON.stringify(error);
    }

    expect(serializedError).not.toBe('');
    expect(serializedError).not.toContain('test-token-key');
    expect(serializedError).not.toContain('test-access-token');
  });

  it('normalizes VNPT webhook-like payloads without preserving raw provider payload', () => {
    const provider = new VnptEKycProvider();

    const result = provider.parseWebhook({
      data: {
        event_id: 'event-1',
        session_id: 'session-1',
        transaction_id: 'transaction-1',
        status: 'technical_error',
        score: '42',
        error_message: 'Timeout'
      }
    });

    expect(result).toMatchObject({
      eventId: 'event-1',
      sessionId: 'session-1',
      providerReference: 'transaction-1',
      status: 'TECHNICAL_ERROR',
      riskScore: 42,
      reason: 'Timeout',
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: 'transaction-1'
      }
    });
    expect(JSON.stringify(result)).not.toContain('test-token-key');
  });
});
