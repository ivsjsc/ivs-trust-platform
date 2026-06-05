import { VnptEkycResult, SellerDocumentInput } from './types';

export interface ApiConfig {
  baseURL: string;
  authHeaders?: Record<string, string>;
}

/**
 * KYC API Service
 * 
 * Handles communication with the backend KYC endpoints:
 * - POST /v1/sellers/me/kyc/submit
 * - GET /v1/sellers/me/kyc/status
 * - POST /v1/sellers/me/kyc/vnpt/session
 */
export class KycApiService {
  private config: ApiConfig;

  constructor(config: ApiConfig) {
    this.config = config;
  }

  /**
   * Submit KYC documents after eKYC verification
   */
  async submitKyc(
    ekycResult: VnptEkycResult,
    options?: {
      metadata?: Record<string, any>;
    }
  ): Promise<any> {
    const documents: SellerDocumentInput[] = this.mapEkycResultToDocuments(ekycResult, options?.metadata);

    const response = await fetch(`${this.config.baseURL}/v1/sellers/me/kyc/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.config.authHeaders
      },
      body: JSON.stringify({ documents })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(`KYC submission failed: ${error.message || response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get current KYC status
   */
  async getKycStatus(): Promise<any> {
    const response = await fetch(`${this.config.baseURL}/v1/sellers/me/kyc/status`, {
      method: 'GET',
      headers: {
        ...this.config.authHeaders
      }
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(`Failed to get KYC status: ${error.message || response.statusText}`);
    }

    return response.json();
  }

  /**
   * Create VNPT eKYC session (for redirect flow)
   */
  async createVnptSession(): Promise<any> {
    const response = await fetch(`${this.config.baseURL}/v1/sellers/me/kyc/vnpt/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.config.authHeaders
      }
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(`Failed to create VNPT session: ${error.message || response.statusText}`);
    }

    return response.json();
  }

  /**
   * Map eKYC SDK results to backend document format
   */
  private mapEkycResultToDocuments(
    result: VnptEkycResult,
    metadata?: Record<string, any>
  ): SellerDocumentInput[] {
    const documents: SellerDocumentInput[] = [];

    // Map document type
    const documentType = this.mapDocumentType(result.type_document);

    // Create document entry with OCR data
    documents.push({
      documentType,
      storageKey: `ekyc-results/${Date.now()}/${documentType}.json`,
      checksum: this.calculateChecksum(result),
      metadata: {
        ocrData: result.ocr_data,
        livenessCard: result.liveness_card,
        livenessFace: result.liveness_face,
        compareFace: result.compare_face,
        images: result.images,
        ...metadata,
        ekycProvider: 'vnpt',
        ekycTimestamp: new Date().toISOString()
      }
    });

    return documents;
  }

  /**
   * Map VNPT document type code to backend document type
   */
  private mapDocumentType(vnptType: number): string {
    switch (vnptType) {
      case -1:
        return 'NATIONAL_ID';
      case 5:
        return 'PASSPORT';
      case 6:
        return 'DRIVER_LICENSE';
      case 7:
        return 'MILITARY_ID';
      default:
        return 'NATIONAL_ID';
    }
  }

  /**
   * Calculate checksum for result data
   */
  private calculateChecksum(result: VnptEkycResult): string {
    const dataString = JSON.stringify(result);
    let hash = 0;
    for (let i = 0; i < dataString.length; i++) {
      const char = dataString.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return `ekyc-${Math.abs(hash).toString(16)}`;
  }
}

export default KycApiService;
