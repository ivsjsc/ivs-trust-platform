import { ModerationStatus } from '@ivs/shared-types';
import { assertModerationStatusTransition } from './moderation-lifecycle';

describe('Moderation status lifecycle', () => {
  it('allows the required three-layer review sequence', () => {
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.SELLER_SUBMIT, ModerationStatus.AI_SCREENING)
    ).not.toThrow();
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.AI_SCREENING, ModerationStatus.MODERATOR_REVIEW)
    ).not.toThrow();
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.MODERATOR_REVIEW, ModerationStatus.EXPERT_REVIEW)
    ).not.toThrow();
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.EXPERT_REVIEW, ModerationStatus.APPROVED_FOR_QR)
    ).not.toThrow();
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.APPROVED_FOR_QR, ModerationStatus.QR_ALLOWED)
    ).not.toThrow();
  });

  it('rejects skipping AI screening', () => {
    expect(() =>
      assertModerationStatusTransition(ModerationStatus.SELLER_SUBMIT, ModerationStatus.MODERATOR_REVIEW)
    ).toThrow('Invalid moderation status transition: SELLER_SUBMIT -> MODERATOR_REVIEW');
  });
});
