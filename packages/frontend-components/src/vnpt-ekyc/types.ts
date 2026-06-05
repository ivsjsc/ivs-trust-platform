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

// KYC Submission Data
export interface KycSubmissionData {
  documentType: string;
  ocrData: VnptEkycResult['ocr_data'];
  livenessCard: VnptEkycResult['liveness_card'];
  livenessFace: VnptEkycResult['liveness_face'];
  compareFace: VnptEkycResult['compare_face'];
  images: VnptEkycResult['images'];
  metadata?: Record<string, any>;
}

// KYC Document Input (matches backend API)
export interface SellerDocumentInput {
  documentType: string;
  storageKey: string;
  checksum: string;
  metadata?: Record<string, any>;
}
