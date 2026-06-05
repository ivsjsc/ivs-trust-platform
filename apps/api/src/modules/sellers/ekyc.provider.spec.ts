import { VnptEKycProvider } from './ekyc.provider';

describe('VnptEKycProvider', () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc/',
      VNPT_EKYC_AUTH_MODE: 'TOKEN_LEVEL_1',
      VNPT_EKYC_TOKEN_ID: 'token-id',
      VNPT_EKYC_TOKEN_KEY: 'token-key'
    };
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
  });

  it('creates a VNPT session server-side and redacts raw response', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            access_token: 'temporary-access-token',
            expires_in: 28800
          }
        })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            session_id: 'session-1',
            redirect_url: 'https://vnpt.example.test/session-1',
            transaction_id: 'transaction-1'
          }
        })
      } as Response);

    const provider = new VnptEKycProvider();
    const session = await provider.createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      legalName: 'Seller Co',
      taxCode: 'tax-code',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });

    expect(session).toEqual({
      provider: 'vnpt',
      sessionId: 'session-1',
      sessionUrl: 'https://vnpt.example.test/session-1',
      expiresAt: undefined,
      providerReference: 'transaction-1',
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: 'transaction-1'
      }
    });
    expect(JSON.stringify(session)).not.toContain('token-key');
    expect(JSON.stringify(session)).not.toContain('temporary-access-token');
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'https://vnpt.example.test/ekyc/auth/token',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'token-id': 'token-id'
        }),
        body: JSON.stringify({
          tokenId: 'token-id',
          tokenKey: 'token-key'
        })
      })
    );
    expect(global.fetch).toHaveBeenCalledWith(
      'https://vnpt.example.test/ekyc/sessions',
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: 'Bearer temporary-access-token',
          'token-id': 'token-id'
        })
      })
    );
    const sessionCall = (global.fetch as jest.Mock).mock.calls[1][1];
    expect(JSON.stringify(sessionCall.headers)).not.toContain('token-key');
  });

  it('falls back from legacy client id and secret aliases to VNPT token id and key', async () => {
    process.env = {
      ...process.env,
      VNPT_EKYC_TOKEN_ID: undefined,
      VNPT_EKYC_TOKEN_KEY: undefined,
      VNPT_EKYC_CLIENT_ID: 'legacy-client-id',
      VNPT_EKYC_CLIENT_SECRET: 'legacy-client-secret'
    };
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            accessToken: 'temporary-access-token',
            expiresIn: 28800
          }
        })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            sessionId: 'session-1',
            sessionUrl: 'https://vnpt.example.test/session-1',
            transactionId: 'transaction-1'
          }
        })
      } as Response);

    await new VnptEKycProvider().createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'https://vnpt.example.test/ekyc/auth/token',
      expect.objectContaining({
        body: JSON.stringify({
          tokenId: 'legacy-client-id',
          tokenKey: 'legacy-client-secret'
        })
      })
    );
  });

  it('caches acquired access token until expiry instead of treating env access token as permanent config', async () => {
    process.env = {
      ...process.env,
      VNPT_EKYC_ACCESS_TOKEN: 'ignored-env-access-token'
    };
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            accessToken: 'acquired-access-token',
            expiresIn: 28800
          }
        })
      } as Response)
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            sessionId: 'session-1',
            sessionUrl: 'https://vnpt.example.test/session-1',
            transactionId: 'transaction-1'
          }
        })
      } as Response);

    const provider = new VnptEKycProvider();
    await provider.createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });
    await provider.createSession({
      sellerId: 'seller-1',
      kycCaseId: 'case-1',
      callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      returnUrl: 'https://app.example.test/kyc/return'
    });

    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(JSON.stringify((global.fetch as jest.Mock).mock.calls)).not.toContain('ignored-env-access-token');
  });

  it('does not include VNPT token secrets in provider error output', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: 'token-key temporary-access-token public-key-ca'
      })
    } as Response);

    let serializedError = '';
    try {
      await new VnptEKycProvider().createSession({
        sellerId: 'seller-1',
        kycCaseId: 'case-1',
        callbackUrl: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
        returnUrl: 'https://app.example.test/kyc/return'
      });
    } catch (error) {
      expect(error).toMatchObject({
        response: expect.objectContaining({
          message: 'VNPT eKYC access token acquisition failed',
          provider: 'vnpt',
          statusCode: 401
        })
      });
      serializedError = JSON.stringify(error);
    }

    expect(serializedError).not.toBe('');
    expect(serializedError).not.toContain('token-key');
    expect(serializedError).not.toContain('temporary-access-token');
    expect(serializedError).not.toContain('public-key-ca');
  });

  it('normalizes VNPT webhook payloads without preserving raw provider payload', () => {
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
    expect(JSON.stringify(result)).not.toContain('token-key');
  });
});
