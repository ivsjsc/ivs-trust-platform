import { ProductStatus } from '@ivs/shared-types';

export const PRODUCT_STATUS_TRANSITIONS: Record<ProductStatus, readonly ProductStatus[]> = {
  [ProductStatus.DRAFT]: [ProductStatus.PENDING_REVIEW, ProductStatus.SUBMITTED, ProductStatus.ARCHIVED],
  [ProductStatus.PENDING_REVIEW]: [ProductStatus.AI_REVIEWING, ProductStatus.NEED_MORE_INFO, ProductStatus.REJECTED],
  [ProductStatus.SUBMITTED]: [ProductStatus.AI_REVIEWING, ProductStatus.NEED_MORE_INFO, ProductStatus.REJECTED],
  [ProductStatus.AI_REVIEWING]: [ProductStatus.MODERATOR_REVIEWING, ProductStatus.NEED_MORE_INFO, ProductStatus.REJECTED],
  [ProductStatus.MODERATOR_REVIEWING]: [ProductStatus.EXPERT_REVIEWING, ProductStatus.NEED_MORE_INFO, ProductStatus.REJECTED],
  [ProductStatus.EXPERT_REVIEWING]: [ProductStatus.APPROVED, ProductStatus.NEED_MORE_INFO, ProductStatus.REJECTED],
  [ProductStatus.APPROVED]: [ProductStatus.ACTIVE, ProductStatus.LOCKED, ProductStatus.ARCHIVED],
  [ProductStatus.REJECTED]: [ProductStatus.DRAFT, ProductStatus.ARCHIVED],
  [ProductStatus.NEED_MORE_INFO]: [ProductStatus.SUBMITTED, ProductStatus.ARCHIVED],
  [ProductStatus.ACTIVE]: [ProductStatus.SUSPENDED, ProductStatus.LOCKED, ProductStatus.ARCHIVED],
  [ProductStatus.SUSPENDED]: [ProductStatus.ACTIVE, ProductStatus.ARCHIVED],
  [ProductStatus.LOCKED]: [ProductStatus.ARCHIVED],
  [ProductStatus.ARCHIVED]: []
};

export function canTransitionProductStatus(from: ProductStatus, to: ProductStatus): boolean {
  return PRODUCT_STATUS_TRANSITIONS[from].includes(to);
}

export function assertProductStatusTransition(from: ProductStatus, to: ProductStatus): void {
  if (!canTransitionProductStatus(from, to)) {
    throw new Error(`Invalid product status transition: ${from} -> ${to}`);
  }
}
