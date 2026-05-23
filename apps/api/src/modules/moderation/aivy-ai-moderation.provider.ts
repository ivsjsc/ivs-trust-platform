export interface AiModerationResult {
  approved: boolean;
  riskScore: number;
  checks: Record<string, boolean>;
  policyFlags: string[];
  providerReference: string;
  rawResponse: {
    redacted: true;
    provider: string;
    reference: string;
  };
}

export interface AivyAiModerationProvider {
  screen(input: {
    productId: string;
    title: string;
    description?: string;
    category?: string;
    imagesMetadata: Record<string, unknown>[];
    documentsMetadata: Record<string, unknown>[];
  }): Promise<AiModerationResult>;
}

export class MockAivyAiModerationProvider implements AivyAiModerationProvider {
  async screen(input: {
    productId: string;
    title: string;
    description?: string;
    category?: string;
    imagesMetadata: Record<string, unknown>[];
    documentsMetadata: Record<string, unknown>[];
  }): Promise<AiModerationResult> {
    const titlePresent = input.title.trim().length > 0;
    const categoryPresent = Boolean(input.category);
    const hasEvidence = input.documentsMetadata.length > 0 || input.imagesMetadata.length > 0;
    const approved = titlePresent && categoryPresent && hasEvidence;

    return {
      approved,
      riskScore: approved ? 21 : 78,
      checks: {
        titlePresent,
        descriptionPresent: Boolean(input.description),
        categoryPresent,
        productEvidencePresent: hasEvidence,
        policyFlagsChecked: true
      },
      policyFlags: approved ? [] : ['INSUFFICIENT_PRODUCT_EVIDENCE'],
      providerReference: `mock-aivy-${input.productId}`,
      rawResponse: {
        redacted: true,
        provider: 'mock-aivy',
        reference: `mock-aivy-${input.productId}`
      }
    };
  }
}
