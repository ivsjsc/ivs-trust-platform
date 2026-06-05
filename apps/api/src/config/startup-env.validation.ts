export interface StartupEnvValidationResult {
  errors: string[];
  warnings: string[];
}

const POSITIVE_INTEGER_ENV_VARS = [
  'PORT',
  'RATE_LIMIT_WINDOW_SECONDS',
  'RATE_LIMIT_MAX_REQUESTS',
  'RATE_LIMIT_VERIFY_WINDOW_SECONDS',
  'RATE_LIMIT_VERIFY_MAX_REQUESTS',
  'SCAN_FREQUENCY_WINDOW_SECONDS',
  'SCAN_FREQUENCY_MAX_SCANS',
  'ANTI_CLONE_WINDOW_SECONDS',
  'ANTI_CLONE_MAX_SCANS_PER_WINDOW'
] as const;

export function validateStartupEnv(env: NodeJS.ProcessEnv = process.env): void {
  const result = collectStartupEnvProblems(env);

  for (const warning of result.warnings) {
    console.warn(`[startup-config] ${warning}`);
  }

  if (result.errors.length > 0) {
    throw new Error(`Startup configuration validation failed:\n${result.errors.map((error) => `- ${error}`).join('\n')}`);
  }
}

export function collectStartupEnvProblems(env: NodeJS.ProcessEnv): StartupEnvValidationResult {
  const result: StartupEnvValidationResult = { errors: [], warnings: [] };

  validateDatabaseUrl(env, result);
  validateQrHmacConfig(env, result);
  validateFirebaseAdminConfig(env, result);
  validateVnptEkycConfig(env, result);
  validateOptionalUrls(env, result);
  validatePositiveIntegerVars(env, result);
  validateProductionFlags(env, result);

  return result;
}

function validateDatabaseUrl(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  if (env.SKIP_PRISMA_CONNECT === 'true') {
    return;
  }

  if (!hasText(env.DATABASE_URL)) {
    result.errors.push('DATABASE_URL is required unless SKIP_PRISMA_CONNECT=true.');
    return;
  }

  if (!isUrlWithProtocol(env.DATABASE_URL, ['postgresql:', 'postgres:'])) {
    result.errors.push('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
}

function validateQrHmacConfig(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  const keys = parseQrHmacKeys(env.QR_HMAC_KEYS, result);
  const activeKid = env.QR_HMAC_ACTIVE_KID;

  if (!hasText(activeKid)) {
    result.errors.push('QR_HMAC_ACTIVE_KID is required and must match a key in QR_HMAC_KEYS.');
  } else if (keys && !keys[activeKid]) {
    result.errors.push('QR_HMAC_ACTIVE_KID must match a key id present in QR_HMAC_KEYS.');
  }

  if (hasText(env.QR_HMAC_ALGORITHM) && env.QR_HMAC_ALGORITHM !== 'HMAC-SHA256') {
    result.errors.push('QR_HMAC_ALGORITHM must be HMAC-SHA256 when set.');
  }
}

function parseQrHmacKeys(
  value: string | undefined,
  result: StartupEnvValidationResult
): Record<string, string> | undefined {
  if (!hasText(value)) {
    result.errors.push('QR_HMAC_KEYS is required and must be a JSON object, for example {"v1":"<secret>"}.');
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    result.errors.push('QR_HMAC_KEYS must be valid JSON object syntax, for example {"v1":"<secret>"}; v1:<secret> is not valid.');
    return undefined;
  }

  if (!isRecord(parsed) || Object.keys(parsed).length === 0) {
    result.errors.push('QR_HMAC_KEYS must be a non-empty JSON object mapping key ids to secret strings.');
    return undefined;
  }

  const invalidEntry = Object.entries(parsed).some(
    ([kid, secret]) => !hasText(kid) || typeof secret !== 'string' || !hasText(secret)
  );
  if (invalidEntry) {
    result.errors.push('QR_HMAC_KEYS must map non-empty key ids to non-empty secret strings.');
    return undefined;
  }

  return parsed as Record<string, string>;
}

function validateFirebaseAdminConfig(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  const hasServiceAccountJson = hasText(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const hasClientEmail = hasText(env.FIREBASE_CLIENT_EMAIL);
  const hasPrivateKey = hasText(env.FIREBASE_PRIVATE_KEY);
  const hasProjectId = hasText(env.FIREBASE_PROJECT_ID) || hasText(env.GOOGLE_CLOUD_PROJECT);
  // Chỉ coi là "individual credentials" (cert mode) khi có clientEmail/privateKey.
  // FIREBASE_PROJECT_ID đứng một mình là cấu hình Application Default Credentials hợp lệ
  // (Cloud Run dùng service account mặc định) — provider sẽ tự initializeApp().
  const hasIndividualCredentialPart = hasClientEmail || hasPrivateKey;

  if (hasServiceAccountJson) {
    validateFirebaseServiceAccountJson(env.FIREBASE_SERVICE_ACCOUNT_JSON, result);
    return;
  }

  if (hasIndividualCredentialPart) {
    if (!hasClientEmail) {
      result.errors.push('FIREBASE_CLIENT_EMAIL is required when using individual Firebase Admin credentials.');
    }
    if (!hasPrivateKey) {
      result.errors.push('FIREBASE_PRIVATE_KEY is required when using individual Firebase Admin credentials.');
    }
    if (!hasProjectId) {
      result.errors.push('FIREBASE_PROJECT_ID or GOOGLE_CLOUD_PROJECT is required when using individual Firebase Admin credentials.');
    }
    return;
  }

  if (env.NODE_ENV === 'production') {
    result.warnings.push(
      'No explicit Firebase Admin credential env vars are set; Firebase Admin will use Application Default Credentials.'
    );
  }
}

function validateFirebaseServiceAccountJson(
  value: string | undefined,
  result: StartupEnvValidationResult
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value ?? '');
  } catch {
    result.errors.push('FIREBASE_SERVICE_ACCOUNT_JSON must be valid service account JSON.');
    return;
  }

  if (!isRecord(parsed)) {
    result.errors.push('FIREBASE_SERVICE_ACCOUNT_JSON must be a JSON object.');
    return;
  }

  for (const field of ['project_id', 'client_email', 'private_key']) {
    if (!hasText(parsed[field])) {
      result.errors.push(`FIREBASE_SERVICE_ACCOUNT_JSON must include ${field}.`);
    }
  }
}

function validateOptionalUrls(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  if (hasText(env.REDIS_URL) && !isUrlWithProtocol(env.REDIS_URL, ['redis:', 'rediss:'])) {
    result.errors.push('REDIS_URL must be a valid redis:// or rediss:// URL when set.');
  }

  if (!hasText(env.FRONTEND_ORIGINS)) {
    return;
  }

  for (const origin of env.FRONTEND_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean)) {
    if (!isUrlWithProtocol(origin, ['http:', 'https:'])) {
      result.errors.push('FRONTEND_ORIGINS must contain only valid http:// or https:// origins.');
      return;
    }
  }
}

function validateVnptEkycConfig(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  if (hasText(env.VNPT_EKYC_ENABLED) && !['true', 'false'].includes(env.VNPT_EKYC_ENABLED)) {
    result.errors.push('VNPT_EKYC_ENABLED must be true or false when set.');
  }

  if (
    hasText(env.VNPT_EKYC_AUTH_MODE) &&
    !['TOKEN_LEVEL_1', 'STATIC_ACCESS_TOKEN_TEST'].includes(env.VNPT_EKYC_AUTH_MODE)
  ) {
    result.errors.push('VNPT_EKYC_AUTH_MODE must be TOKEN_LEVEL_1 or STATIC_ACCESS_TOKEN_TEST when set.');
  }

  if (env.VNPT_EKYC_ENABLED !== 'true') {
    return;
  }

  for (const name of ['VNPT_EKYC_API_BASE_URL', 'VNPT_EKYC_CALLBACK_URL', 'VNPT_EKYC_RETURN_URL', 'VNPT_EKYC_WEBHOOK_SECRET']) {
    if (!hasText(env[name])) {
      result.errors.push(`${name} is required when VNPT_EKYC_ENABLED=true.`);
    }
  }

  const authMode = env.VNPT_EKYC_AUTH_MODE ?? 'TOKEN_LEVEL_1';
  const hasTokenId = hasText(env.VNPT_EKYC_TOKEN_ID) || hasText(env.VNPT_EKYC_CLIENT_ID);
  const hasTokenKey = hasText(env.VNPT_EKYC_TOKEN_KEY) || hasText(env.VNPT_EKYC_CLIENT_SECRET);

  if (authMode === 'TOKEN_LEVEL_1') {
    if (!hasTokenId) {
      result.errors.push('VNPT_EKYC_TOKEN_ID or VNPT_EKYC_CLIENT_ID is required when VNPT_EKYC_AUTH_MODE=TOKEN_LEVEL_1.');
    }
    if (!hasTokenKey) {
      result.errors.push('VNPT_EKYC_TOKEN_KEY or VNPT_EKYC_CLIENT_SECRET is required when VNPT_EKYC_AUTH_MODE=TOKEN_LEVEL_1.');
    }
  }

  if (authMode === 'STATIC_ACCESS_TOKEN_TEST') {
    if (!hasText(env.VNPT_EKYC_ACCESS_TOKEN)) {
      result.errors.push('VNPT_EKYC_ACCESS_TOKEN is required when VNPT_EKYC_AUTH_MODE=STATIC_ACCESS_TOKEN_TEST.');
    }
    if (env.NODE_ENV === 'production') {
      result.errors.push('VNPT_EKYC_AUTH_MODE=STATIC_ACCESS_TOKEN_TEST must not be used in production.');
    }
  }

  for (const name of ['VNPT_EKYC_API_BASE_URL', 'VNPT_EKYC_CALLBACK_URL', 'VNPT_EKYC_RETURN_URL']) {
    if (hasText(env[name]) && !isUrlWithProtocol(env[name], ['http:', 'https:'])) {
      result.errors.push(`${name} must be a valid http:// or https:// URL.`);
    }
  }
}

function validatePositiveIntegerVars(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  for (const name of POSITIVE_INTEGER_ENV_VARS) {
    const value = env[name];
    if (!hasText(value)) {
      continue;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      result.errors.push(`${name} must be a positive integer when set.`);
    }
  }
}

function validateProductionFlags(env: NodeJS.ProcessEnv, result: StartupEnvValidationResult): void {
  if (env.NODE_ENV === 'production' && env.ALLOW_INSECURE_AUTH_HEADERS === 'true') {
    result.warnings.push('ALLOW_INSECURE_AUTH_HEADERS=true is ignored in production and should be removed.');
  }
}

function isUrlWithProtocol(value: string | undefined, allowedProtocols: string[]): boolean {
  if (!hasText(value)) {
    return false;
  }

  try {
    const url = new URL(value);
    return allowedProtocols.includes(url.protocol);
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
