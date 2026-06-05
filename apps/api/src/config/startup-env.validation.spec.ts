import { collectStartupEnvProblems } from './startup-env.validation';

const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://ivs:password@localhost:5432/ivs?schema=public',
  QR_HMAC_KEYS: JSON.stringify({ v1: 'localtestsecret' }),
  QR_HMAC_ACTIVE_KID: 'v1',
  QR_HMAC_ALGORITHM: 'HMAC-SHA256'
};

describe('startup env validation', () => {
  it('accepts the required API startup env vars', () => {
    const result = collectStartupEnvProblems(baseEnv);

    expect(result.errors).toEqual([]);
  });

  it('reports QR_HMAC_KEYS format without leaking values', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      QR_HMAC_KEYS: 'v1:super-secret-value'
    });
    const errors = result.errors.join('\n');

    expect(errors).toContain('QR_HMAC_KEYS');
    expect(errors).not.toContain('super-secret-value');
  });

  it('requires QR_HMAC_ACTIVE_KID to match QR_HMAC_KEYS', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      QR_HMAC_ACTIVE_KID: 'v2'
    });

    expect(result.errors).toContain('QR_HMAC_ACTIVE_KID must match a key id present in QR_HMAC_KEYS.');
  });

  it('accepts FIREBASE_PROJECT_ID alone as Application Default Credentials (no cert fields required)', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      FIREBASE_PROJECT_ID: 'ecommerce-acf'
    });

    expect(result.errors).toEqual([]);
  });

  it('requires cert fields only when client email or private key is provided', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      FIREBASE_PROJECT_ID: 'ecommerce-acf',
      FIREBASE_CLIENT_EMAIL: 'svc@ecommerce-acf.iam.gserviceaccount.com'
    });

    expect(result.errors).toContain('FIREBASE_PRIVATE_KEY is required when using individual Firebase Admin credentials.');
  });

  it('requires DATABASE_URL unless Prisma startup connect is skipped', () => {
    const missingDatabaseUrl = collectStartupEnvProblems({
      ...baseEnv,
      DATABASE_URL: undefined
    });
    const skippedPrismaConnect = collectStartupEnvProblems({
      ...baseEnv,
      DATABASE_URL: undefined,
      SKIP_PRISMA_CONNECT: 'true'
    });

    expect(missingDatabaseUrl.errors).toContain('DATABASE_URL is required unless SKIP_PRISMA_CONNECT=true.');
    expect(skippedPrismaConnect.errors).not.toContain('DATABASE_URL is required unless SKIP_PRISMA_CONNECT=true.');
  });

  it('does not require VNPT eKYC vars when VNPT integration is disabled', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'false'
    });

    expect(result.errors).toEqual([]);
  });

  it('requires VNPT eKYC vars when VNPT integration is enabled', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'TOKEN_LEVEL_1'
    });

    expect(result.errors).toEqual(
      expect.arrayContaining([
        'VNPT_EKYC_API_BASE_URL is required when VNPT_EKYC_ENABLED=true.',
        'VNPT_EKYC_TOKEN_ID or VNPT_EKYC_CLIENT_ID is required when VNPT_EKYC_AUTH_MODE=TOKEN_LEVEL_1.',
        'VNPT_EKYC_TOKEN_KEY or VNPT_EKYC_CLIENT_SECRET is required when VNPT_EKYC_AUTH_MODE=TOKEN_LEVEL_1.',
        'VNPT_EKYC_CALLBACK_URL is required when VNPT_EKYC_ENABLED=true.',
        'VNPT_EKYC_RETURN_URL is required when VNPT_EKYC_ENABLED=true.',
        'VNPT_EKYC_WEBHOOK_SECRET is required when VNPT_EKYC_ENABLED=true.'
      ])
    );
  });

  it('accepts complete VNPT TOKEN_LEVEL_1 config without requiring access token', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'TOKEN_LEVEL_1',
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc',
      VNPT_EKYC_TOKEN_ID: 'token-id',
      VNPT_EKYC_TOKEN_KEY: 'super-secret-vnpt-token-key',
      VNPT_EKYC_CALLBACK_URL: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      VNPT_EKYC_RETURN_URL: 'https://app.example.test/seller/kyc/return',
      VNPT_EKYC_WEBHOOK_SECRET: 'super-secret-vnpt-webhook-secret'
    });

    expect(result.errors.join('\n')).not.toContain('super-secret-vnpt');
    expect(result.errors).toEqual([]);
  });

  it('accepts backward-compatible VNPT client id and secret aliases for TOKEN_LEVEL_1', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'TOKEN_LEVEL_1',
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc',
      VNPT_EKYC_CLIENT_ID: 'legacy-client-id',
      VNPT_EKYC_CLIENT_SECRET: 'legacy-client-secret',
      VNPT_EKYC_CALLBACK_URL: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      VNPT_EKYC_RETURN_URL: 'https://app.example.test/seller/kyc/return',
      VNPT_EKYC_WEBHOOK_SECRET: 'webhook-secret'
    });

    expect(result.errors).toEqual([]);
  });

  it('requires access token only for explicit static-token test mode', () => {
    const tokenLevelResult = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'TOKEN_LEVEL_1',
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc',
      VNPT_EKYC_TOKEN_ID: 'token-id',
      VNPT_EKYC_TOKEN_KEY: 'token-key',
      VNPT_EKYC_CALLBACK_URL: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      VNPT_EKYC_RETURN_URL: 'https://app.example.test/seller/kyc/return',
      VNPT_EKYC_WEBHOOK_SECRET: 'webhook-secret',
      VNPT_EKYC_ACCESS_TOKEN: undefined
    });
    const staticTokenResult = collectStartupEnvProblems({
      ...baseEnv,
      NODE_ENV: 'test',
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'STATIC_ACCESS_TOKEN_TEST',
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc',
      VNPT_EKYC_CALLBACK_URL: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      VNPT_EKYC_RETURN_URL: 'https://app.example.test/seller/kyc/return',
      VNPT_EKYC_WEBHOOK_SECRET: 'webhook-secret',
      VNPT_EKYC_ACCESS_TOKEN: undefined
    });

    expect(tokenLevelResult.errors).toEqual([]);
    expect(staticTokenResult.errors).toContain(
      'VNPT_EKYC_ACCESS_TOKEN is required when VNPT_EKYC_AUTH_MODE=STATIC_ACCESS_TOKEN_TEST.'
    );
  });

  it('does not allow static-token VNPT test mode in production', () => {
    const result = collectStartupEnvProblems({
      ...baseEnv,
      VNPT_EKYC_ENABLED: 'true',
      VNPT_EKYC_AUTH_MODE: 'STATIC_ACCESS_TOKEN_TEST',
      VNPT_EKYC_API_BASE_URL: 'https://vnpt.example.test/ekyc',
      VNPT_EKYC_CALLBACK_URL: 'https://api.example.test/v1/webhooks/vnpt/ekyc',
      VNPT_EKYC_RETURN_URL: 'https://app.example.test/seller/kyc/return',
      VNPT_EKYC_WEBHOOK_SECRET: 'webhook-secret',
      VNPT_EKYC_ACCESS_TOKEN: 'temporary-access-token'
    });

    expect(result.errors).toContain('VNPT_EKYC_AUTH_MODE=STATIC_ACCESS_TOKEN_TEST must not be used in production.');
    expect(result.errors.join('\n')).not.toContain('temporary-access-token');
  });
});
