/**
 * VNPT eKYC SDK Web - TypeScript Type Definitions
 * 
 * Type definitions for integrating VNPT eKYC SDK Web into React applications
 */

// SDK Configuration Parameters
export interface VnptEkycConfig {
  BACKEND_URL: string;
  TOKEN_KEY: string;
  TOKEN_ID: string;
  AUTHORIZION?: string;
  ENABLE_GGCAPCHAR?: boolean;
  PARRENT_ID: string;
  FLOW_TYPE?: 'DOCUMENT' | 'FACE';
  SHOW_RESULT?: boolean;
  SHOW_HELP?: boolean;
  SHOW_TRADEMARK?: boolean;
  CHECK_LIVENESS_CARD?: boolean;
  CHECK_LIVENESS_FACE?: boolean;
  CHECK_MASKED_FACE?: boolean;
  COMPARE_FACE?: boolean;
  LANGUAGE?: 'vi' | 'en';
  LIST_ITEM?: number[];
  TYPE_DOCUMENT?: number;
  USE_WEBCAM?: boolean;
  USE_UPLOAD?: boolean;
  ADVANCE_LIVENESS_FACE?: boolean;
  LIST_CHOOSE_STYLE?: StyleConfig;
  CAPTURE_IMAGE_STYLE?: StyleConfig;
  RESULT_DEFAULT_STYLE?: StyleConfig;
  MOBILE_STYLE?: StyleConfig;
}

// Document Type Codes
export enum DocumentType {
  ID_CARD = -1,
  PASSPORT = 5,
  DRIVER_LICENSE = 6,
  MILITARY_ID = 7,
  SHOW_ALL = 99
}

// Style Configuration Object
export interface StyleConfig {
  [key: string]: string | undefined;
}

// SDK Callback Result
export interface VnptEkycResult {
  type_document: number;
  ocr_data?: {
    id_number?: string;
    full_name?: string;
    date_of_birth?: string;
    gender?: string;
    nationality?: string;
    place_of_origin?: string;
    place_of_residence?: string;
    date_of_expiry?: string;
    issue_date?: string;
    personal_identification?: string;
    [key: string]: any;
  };
  liveness_card?: {
    score?: number;
    result?: boolean;
    [key: string]: any;
  };
  liveness_face?: {
    score?: number;
    result?: boolean;
    [key: string]: any;
  };
  compare_face?: {
    score?: number;
    result?: boolean;
    [key: string]: any;
  };
  masked_face?: {
    score?: number;
    result?: boolean;
    [key: string]: any;
  };
  images?: {
    card_front?: string;
    card_back?: string;
    face?: string;
    [key: string]: any;
  };
  [key: string]: any;
}

// SDK Callback Function Type
export type VnptEkycCallback = (result: VnptEkycResult) => void;

// Global SDK Interface
export interface VnptEkycSDK {
  init(config: VnptEkycConfig, callback: VnptEkycCallback): void;
  viewResult(documentType: number, result: VnptEkycResult): void;
}

// Component Props
export interface VnptEkycComponentProps {
  onEkycComplete: (result: VnptEkycResult) => void;
  onError?: (error: Error) => void;
  config?: Partial<VnptEkycConfig>;
  containerId?: string;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}

export type SellerKycStatus =
  | 'NOT_SUBMITTED'
  | 'REQUESTED'
  | 'PROCESSING'
  | 'AUTO_CHECKING'
  | 'MANUAL_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'TECHNICAL_ERROR'
  | 'ERROR'
  | 'EXPIRED';

export type LegacySellerKycStatus =
  | 'not_started'
  | 'draft'
  | 'submitted'
  | 'provider_pending'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'failed';

export interface SellerKycSessionRecord {
  id?: string | null;
  sessionId?: string | null;
  applicationId?: string | null;
  provider?: string | null;
  status?: SellerKycStatus | LegacySellerKycStatus | string | null;
  providerStatus?: string | null;
  providerCode?: string | null;
  providerMessage?: string | null;
  technicalError?: unknown;
  providerError?: unknown;
  errorMessage?: string | null;
  sdkUrl?: string | null;
  redirectUrl?: string | null;
  launchUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  expiresAt?: string | null;
}

export interface SellerKycStatusPayload {
  sellerFinalStatus?: string | null;
  sellerKycStatus?: string | null;
  sellerStatus?: string | null;
  finalStatus?: string | null;
  kycStatus?: string | null;
  latestVnptSessionStatus?: string | null;
  latestSessionStatus?: string | null;
  vnptSessionStatus?: string | null;
  sessionStatus?: string | null;
  latestVnptSession?: SellerKycSessionRecord | null;
  latestSession?: SellerKycSessionRecord | null;
  session?: SellerKycSessionRecord | null;
  sessions?: SellerKycSessionRecord[];
}

export interface StartSellerVnptKycSessionInput {
  returnUrl?: string;
}

export interface StartSellerVnptKycSessionResult extends SellerKycSessionRecord {
  message?: string | null;
}

const LEGACY_STATUS_MAP: Record<LegacySellerKycStatus, SellerKycStatus> = {
  not_started: 'NOT_SUBMITTED',
  draft: 'REQUESTED',
  submitted: 'REQUESTED',
  provider_pending: 'PROCESSING',
  approved: 'APPROVED',
  rejected: 'REJECTED',
  expired: 'EXPIRED',
  failed: 'TECHNICAL_ERROR'
};

const KYC_STATUS_SET = new Set<SellerKycStatus>([
  'NOT_SUBMITTED',
  'REQUESTED',
  'PROCESSING',
  'AUTO_CHECKING',
  'MANUAL_REVIEW',
  'APPROVED',
  'REJECTED',
  'TECHNICAL_ERROR',
  'ERROR',
  'EXPIRED'
]);

export function normalizeKycStatus(status: SellerKycStatus | LegacySellerKycStatus | string | null | undefined): SellerKycStatus {
  if (!status) {
    return 'NOT_SUBMITTED';
  }

  const raw = String(status).trim();
  if (raw in LEGACY_STATUS_MAP) {
    return LEGACY_STATUS_MAP[raw as LegacySellerKycStatus];
  }

  const normalized = raw.toUpperCase().replace(/[\s-]+/g, '_') as SellerKycStatus;
  return KYC_STATUS_SET.has(normalized) ? normalized : 'ERROR';
}

export function isTerminalKycStatus(status: SellerKycStatus | LegacySellerKycStatus | string | null | undefined): boolean {
  const normalized = normalizeKycStatus(status);
  return ['APPROVED', 'REJECTED', 'EXPIRED', 'TECHNICAL_ERROR', 'ERROR'].includes(normalized);
}

export function getLatestKycSession(payload: SellerKycStatusPayload | null | undefined): SellerKycSessionRecord | null {
  return payload?.latestVnptSession ?? payload?.latestSession ?? payload?.session ?? payload?.sessions?.[0] ?? null;
}

export function getSellerFinalKycStatus(payload: SellerKycStatusPayload | null | undefined): SellerKycStatus {
  return normalizeKycStatus(
    payload?.sellerFinalStatus ??
      payload?.sellerKycStatus ??
      payload?.sellerStatus ??
      payload?.finalStatus ??
      payload?.kycStatus
  );
}

export function getLatestVnptSessionStatus(payload: SellerKycStatusPayload | null | undefined): SellerKycStatus {
  const latestSession = getLatestKycSession(payload);
  return normalizeKycStatus(
    payload?.latestVnptSessionStatus ??
      payload?.latestSessionStatus ??
      payload?.vnptSessionStatus ??
      payload?.sessionStatus ??
      latestSession?.status ??
      latestSession?.providerStatus
  );
}

export function getSafeKycLaunchUrl(input: StartSellerVnptKycSessionResult | SellerKycSessionRecord | null | undefined): string | null {
  const raw = input?.sdkUrl ?? input?.redirectUrl ?? input?.launchUrl;
  if (!raw || typeof window === 'undefined') {
    return null;
  }

  try {
    const url = new URL(raw, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}
