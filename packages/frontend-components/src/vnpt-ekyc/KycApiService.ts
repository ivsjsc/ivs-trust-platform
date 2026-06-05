import type {
  SellerKycStatusPayload,
  StartSellerVnptKycSessionInput,
  StartSellerVnptKycSessionResult
} from './types';

export interface ApiConfig {
  baseURL: string;
  authHeaders?: Record<string, string>;
}

export class KycApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly payload?: unknown
  ) {
    super(message);
    this.name = 'KycApiError';
  }
}

export class KycApiService {
  private readonly config: ApiConfig;

  constructor(config: ApiConfig) {
    this.config = config;
  }

  async getKycStatus(): Promise<SellerKycStatusPayload> {
    return this.request<SellerKycStatusPayload>('/v1/sellers/me/kyc/status');
  }

  async createVnptSession(input: StartSellerVnptKycSessionInput = {}): Promise<StartSellerVnptKycSessionResult> {
    return this.request<StartSellerVnptKycSessionResult>('/v1/sellers/me/kyc/vnpt/session', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');

    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    for (const [key, value] of Object.entries(this.config.authHeaders ?? {})) {
      headers.set(key, value);
    }

    let response: Response;
    try {
      response = await fetch(this.url(path), {
        ...options,
        headers
      });
    } catch (error) {
      throw new KycApiError(0, 'Unable to reach IVS Trust KYC API', error);
    }

    const payload = await readJsonResponse(response);
    if (!response.ok) {
      throw new KycApiError(response.status, getErrorMessage(payload, response.statusText), payload);
    }

    return payload as T;
  }

  private url(path: string): string {
    const base = this.config.baseURL.trim().replace(/\/+$/, '');
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;

    if (base.endsWith('/v1') && normalizedPath.startsWith('/v1/')) {
      return `${base}${normalizedPath.slice(3)}`;
    }

    return `${base}${normalizedPath}`;
  }
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    return String((payload as { message: unknown }).message);
  }

  return fallback || 'KYC API request failed';
}

export default KycApiService;
