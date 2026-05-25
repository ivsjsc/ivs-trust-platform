import { Injectable } from '@nestjs/common';

export const EKYC_PROVIDER = 'EKYC_PROVIDER';

export interface EKycResult {
  verified: boolean;
  riskScore: number;
  checks: Record<string, boolean>;
  providerReference: string;
  rawResponse: {
    redacted: true;
    provider: string;
    reference: string;
  };
}

export interface EKycProvider {
  verify(input: {
    sellerId: string;
    legalName?: string;
    taxCode?: string;
    documentTypes: string[];
  }): Promise<EKycResult>;
}

@Injectable()
export class MockEKycProvider implements EKycProvider {
  async verify(input: {
    sellerId: string;
    legalName?: string;
    taxCode?: string;
    documentTypes: string[];
  }): Promise<EKycResult> {
    const hasIdentityDocument = input.documentTypes.length > 0;
    const hasProfileName = Boolean(input.legalName);
    const verified = hasIdentityDocument && hasProfileName;

    return {
      verified,
      riskScore: verified ? 18 : 72,
      checks: {
        profileNamePresent: hasProfileName,
        documentMetadataPresent: hasIdentityDocument,
        biometricRawDataStored: false,
        sensitiveRawResponseRedacted: true,
        businessRegistryMocked: Boolean(input.taxCode)
      },
      providerReference: `mock-ekyc-${input.sellerId}`,
      rawResponse: {
        redacted: true,
        provider: 'mock-ekyc',
        reference: `mock-ekyc-${input.sellerId}`
      }
    };
  }
}
