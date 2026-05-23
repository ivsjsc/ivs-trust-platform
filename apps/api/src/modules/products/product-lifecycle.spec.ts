import { ProductStatus } from '@ivs/shared-types';
import { assertProductStatusTransition, canTransitionProductStatus } from './product-lifecycle';

describe('Product status lifecycle', () => {
  it('allows the product moderation happy path', () => {
    expect(canTransitionProductStatus(ProductStatus.DRAFT, ProductStatus.SUBMITTED)).toBe(true);
    expect(canTransitionProductStatus(ProductStatus.SUBMITTED, ProductStatus.AI_REVIEWING)).toBe(true);
    expect(canTransitionProductStatus(ProductStatus.AI_REVIEWING, ProductStatus.MODERATOR_REVIEWING)).toBe(true);
    expect(canTransitionProductStatus(ProductStatus.MODERATOR_REVIEWING, ProductStatus.EXPERT_REVIEWING)).toBe(true);
    expect(canTransitionProductStatus(ProductStatus.EXPERT_REVIEWING, ProductStatus.APPROVED)).toBe(true);
  });

  it('rejects invalid direct approval', () => {
    expect(() => assertProductStatusTransition(ProductStatus.DRAFT, ProductStatus.APPROVED)).toThrow(
      'Invalid product status transition: DRAFT -> APPROVED'
    );
  });
});
