import { generateProductHash } from './product-hash';

describe('generateProductHash', () => {
  const input = {
    productId: 'product_1',
    skuId: 'sku_1',
    batchId: 'batch_1',
    serialNo: 'serial_1',
    sellerId: 'seller_1',
    createdTimestamp: '2026-01-01T00:00:00.000Z'
  };

  it('is deterministic for the same normalized product data', () => {
    expect(generateProductHash(input)).toBe(generateProductHash({ ...input }));
  });

  it('changes when any included product field changes', () => {
    const baseline = generateProductHash(input);

    expect(generateProductHash({ ...input, productId: 'product_2' })).not.toBe(baseline);
    expect(generateProductHash({ ...input, skuId: 'sku_2' })).not.toBe(baseline);
    expect(generateProductHash({ ...input, batchId: 'batch_2' })).not.toBe(baseline);
    expect(generateProductHash({ ...input, serialNo: 'serial_2' })).not.toBe(baseline);
    expect(generateProductHash({ ...input, sellerId: 'seller_2' })).not.toBe(baseline);
    expect(generateProductHash({ ...input, createdTimestamp: '2026-01-02T00:00:00.000Z' })).not.toBe(baseline);
  });
});
