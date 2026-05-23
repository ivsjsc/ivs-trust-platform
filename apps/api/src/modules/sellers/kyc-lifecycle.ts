import { KycStatus } from '@ivs/shared-types';

export const KYC_STATUS_TRANSITIONS: Record<KycStatus, readonly KycStatus[]> = {
  [KycStatus.DRAFT]: [KycStatus.SUBMITTED],
  [KycStatus.SUBMITTED]: [KycStatus.IN_REVIEW, KycStatus.AUTO_CHECKING, KycStatus.NEED_MORE_INFO],
  [KycStatus.IN_REVIEW]: [KycStatus.APPROVED, KycStatus.REJECTED, KycStatus.NEED_MORE_INFO, KycStatus.SUSPENDED],
  [KycStatus.AUTO_CHECKING]: [KycStatus.MANUAL_REVIEW, KycStatus.NEED_MORE_INFO, KycStatus.REJECTED],
  [KycStatus.NEED_MORE_INFO]: [KycStatus.SUBMITTED, KycStatus.SUSPENDED],
  [KycStatus.MANUAL_REVIEW]: [KycStatus.APPROVED, KycStatus.REJECTED, KycStatus.NEED_MORE_INFO, KycStatus.SUSPENDED],
  [KycStatus.APPROVED]: [KycStatus.SUSPENDED, KycStatus.EXPIRED],
  [KycStatus.REJECTED]: [KycStatus.SUBMITTED, KycStatus.SUSPENDED],
  [KycStatus.SUSPENDED]: [],
  [KycStatus.EXPIRED]: [KycStatus.SUBMITTED]
};

export function canTransitionKycStatus(from: KycStatus, to: KycStatus): boolean {
  return KYC_STATUS_TRANSITIONS[from].includes(to);
}

export function assertKycStatusTransition(from: KycStatus, to: KycStatus): void {
  if (!canTransitionKycStatus(from, to)) {
    throw new Error(`Invalid KYC status transition: ${from} -> ${to}`);
  }
}
