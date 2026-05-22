export interface BlockchainAnchorReceipt {
  provider: string;
  anchorId: string;
  anchoredAt: Date;
  metadata?: Record<string, unknown>;
}

export interface BlockchainAnchoringAdapter {
  anchorQrBatch(input: {
    batchId: string;
    qrCodeIds: string[];
    merkleRoot?: string;
  }): Promise<BlockchainAnchorReceipt>;
}

export class MockBlockchainAnchoringAdapter implements BlockchainAnchoringAdapter {
  async anchorQrBatch(input: {
    batchId: string;
    qrCodeIds: string[];
    merkleRoot?: string;
  }): Promise<BlockchainAnchorReceipt> {
    return {
      provider: 'mock',
      anchorId: `mock-anchor-${input.batchId}-${input.qrCodeIds.length}`,
      anchoredAt: new Date(),
      metadata: {
        merkleRoot: input.merkleRoot,
        qrCodeCount: input.qrCodeIds.length
      }
    };
  }
}
