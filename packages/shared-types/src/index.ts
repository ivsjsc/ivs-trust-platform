export enum KycStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  IN_REVIEW = 'IN_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED'
}

export enum ProductStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  ARCHIVED = 'ARCHIVED'
}

export enum ModerationStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  NEEDS_MORE_INFO = 'NEEDS_MORE_INFO',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CLOSED = 'CLOSED'
}

export enum QrStatus {
  CREATED = 'CREATED',
  PENDING_PRINT = 'PENDING_PRINT',
  PRINTED = 'PRINTED',
  ACTIVATED = 'ACTIVATED',
  GENUINE = 'GENUINE',
  SUSPECT = 'SUSPECT',
  INVALID = 'INVALID',
  VOIDED = 'VOIDED',
  EXPIRED = 'EXPIRED',
  LOCKED = 'LOCKED',
  RECALLED = 'RECALLED'
}

export enum PrintBatchStatus {
  CREATED = 'CREATED',
  PENDING_PRINT = 'PENDING_PRINT',
  PRINTING = 'PRINTING',
  PRINTED = 'PRINTED',
  PARTIALLY_PRINTED = 'PARTIALLY_PRINTED',
  FAILED = 'FAILED',
  VOIDED = 'VOIDED'
}

export enum OrderStatus {
  DRAFT = 'DRAFT',
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID = 'PAID',
  FULFILLING = 'FULFILLING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED'
}

export enum EscrowStatus {
  NOT_REQUIRED = 'NOT_REQUIRED',
  HELD = 'HELD',
  RELEASED = 'RELEASED',
  DISPUTED = 'DISPUTED',
  REFUNDED = 'REFUNDED'
}

export enum FraudCaseStatus {
  OPEN = 'OPEN',
  INVESTIGATING = 'INVESTIGATING',
  CONFIRMED = 'CONFIRMED',
  DISMISSED = 'DISMISSED',
  CLOSED = 'CLOSED'
}

export type PublicVerifyResult = 'GENUINE' | 'SUSPECT' | 'INVALID' | 'VOIDED' | 'EXPIRED';

export interface ProductSummary {
  productId: string;
  skuId?: string;
  batchId?: string;
  serialNo?: string;
  name?: string;
  brand?: string;
  skuCode?: string;
  batchCode?: string;
  publicRef?: string;
}

export interface SellerSummary {
  sellerId: string;
  displayName?: string;
  verified?: boolean;
  publicRef?: string;
}

export interface PublicProductSummary {
  name?: string;
  brand?: string;
  skuCode?: string;
  batchCode?: string;
  publicRef?: string;
}

export interface PublicSellerSummary {
  displayName?: string;
  verified?: boolean;
  publicRef?: string;
}

export interface PublicVerifyResponse {
  result: PublicVerifyResult;
  productSummary?: PublicProductSummary;
  sellerSummary?: PublicSellerSummary;
  warningMessage?: string | null;
  supportAction?: string | null;
}
