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
});
