export enum KycStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  IN_REVIEW = 'IN_REVIEW',
  AUTO_CHECKING = 'AUTO_CHECKING',
  NEED_MORE_INFO = 'NEED_MORE_INFO',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
  EXPIRED = 'EXPIRED'
}

export enum ProductStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  SUBMITTED = 'SUBMITTED',
  AI_REVIEWING = 'AI_REVIEWING',
  MODERATOR_REVIEWING = 'MODERATOR_REVIEWING',
  EXPERT_REVIEWING = 'EXPERT_REVIEWING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  NEED_MORE_INFO = 'NEED_MORE_INFO',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  LOCKED = 'LOCKED',
  ARCHIVED = 'ARCHIVED'
}

export enum ModerationStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  NEEDS_MORE_INFO = 'NEEDS_MORE_INFO',
  APPROVED = 'APPROVED',
  SELLER_SUBMIT = 'SELLER_SUBMIT',
  AI_SCREENING = 'AI_SCREENING',
  MODERATOR_REVIEW = 'MODERATOR_REVIEW',
  EXPERT_REVIEW = 'EXPERT_REVIEW',
  APPROVED_FOR_QR = 'APPROVED_FOR_QR',
  QR_ALLOWED = 'QR_ALLOWED',
  NEED_MORE_INFO = 'NEED_MORE_INFO',
  REJECTED = 'REJECTED',
  CLOSED = 'CLOSED'
}

export enum QrBatchRequestStatus {
  PENDING_ADMIN_APPROVAL = 'PENDING_ADMIN_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  QR_BATCH_CREATED = 'QR_BATCH_CREATED'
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

export enum PrintJobStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  EXPORTING = 'EXPORTING',
  EXPORTED = 'EXPORTED',
  PRINTING = 'PRINTING',
  PRINTED = 'PRINTED',
  ACTIVATION_PENDING = 'ACTIVATION_PENDING',
  ACTIVATED = 'ACTIVATED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  VOIDED = 'VOIDED'
}

export enum PrinterDeviceStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  MAINTENANCE = 'MAINTENANCE',
  REVOKED = 'REVOKED'
}

export enum PrintExportFormat {
  CSV = 'CSV',
  JSON = 'JSON',
  PDF_MANIFEST = 'PDF_MANIFEST',
  PNG_ZIP = 'PNG_ZIP',
  SVG_ZIP = 'SVG_ZIP'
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

export enum ScanRiskEventStatus {
  OPEN = 'OPEN',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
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
