import { createHash } from 'crypto';
import { canonicalJson, isoTimestamp } from '@ivs/common';

export interface ProductHashInput {
  productId: string;
  skuId: string;
  batchId: string;
  serialNo: string;
  sellerId: string;
  createdTimestamp: Date | string | number;
}

export function generateProductHash(input: ProductHashInput): string {
  const canonicalPayload = canonicalJson({
    batchId: input.batchId,
    createdTimestamp: isoTimestamp(input.createdTimestamp),
    productId: input.productId,
    sellerId: input.sellerId,
    serialNo: input.serialNo,
    skuId: input.skuId
  });

  return createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}
