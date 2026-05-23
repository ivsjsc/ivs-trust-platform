import { ModerationStatus } from '@ivs/shared-types';

export const MODERATION_STATUS_TRANSITIONS: Record<ModerationStatus, readonly ModerationStatus[]> = {
  [ModerationStatus.OPEN]: [ModerationStatus.SELLER_SUBMIT, ModerationStatus.AI_SCREENING],
  [ModerationStatus.IN_REVIEW]: [ModerationStatus.AI_SCREENING, ModerationStatus.NEEDS_MORE_INFO, ModerationStatus.REJECTED],
  [ModerationStatus.NEEDS_MORE_INFO]: [ModerationStatus.SELLER_SUBMIT, ModerationStatus.CLOSED],
  [ModerationStatus.APPROVED]: [ModerationStatus.APPROVED_FOR_QR, ModerationStatus.QR_ALLOWED],
  [ModerationStatus.SELLER_SUBMIT]: [ModerationStatus.AI_SCREENING, ModerationStatus.NEED_MORE_INFO],
  [ModerationStatus.AI_SCREENING]: [ModerationStatus.MODERATOR_REVIEW, ModerationStatus.NEED_MORE_INFO, ModerationStatus.REJECTED],
  [ModerationStatus.MODERATOR_REVIEW]: [
    ModerationStatus.EXPERT_REVIEW,
    ModerationStatus.NEED_MORE_INFO,
    ModerationStatus.REJECTED
  ],
  [ModerationStatus.EXPERT_REVIEW]: [
    ModerationStatus.APPROVED_FOR_QR,
    ModerationStatus.NEED_MORE_INFO,
    ModerationStatus.REJECTED
  ],
  [ModerationStatus.APPROVED_FOR_QR]: [ModerationStatus.QR_ALLOWED],
  [ModerationStatus.QR_ALLOWED]: [ModerationStatus.CLOSED],
  [ModerationStatus.NEED_MORE_INFO]: [ModerationStatus.SELLER_SUBMIT, ModerationStatus.CLOSED],
  [ModerationStatus.REJECTED]: [ModerationStatus.CLOSED],
  [ModerationStatus.CLOSED]: []
};

export function assertModerationStatusTransition(from: ModerationStatus, to: ModerationStatus): void {
  if (!MODERATION_STATUS_TRANSITIONS[from].includes(to)) {
    throw new Error(`Invalid moderation status transition: ${from} -> ${to}`);
  }
}
