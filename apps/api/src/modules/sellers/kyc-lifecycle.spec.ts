import { KycStatus } from '@ivs/shared-types';
import { assertKycStatusTransition, canTransitionKycStatus } from './kyc-lifecycle';

describe('KYC status lifecycle', () => {
  it('allows valid KYC transitions', () => {
    expect(canTransitionKycStatus(KycStatus.DRAFT, KycStatus.SUBMITTED)).toBe(true);
    expect(canTransitionKycStatus(KycStatus.SUBMITTED, KycStatus.AUTO_CHECKING)).toBe(true);
    expect(canTransitionKycStatus(KycStatus.AUTO_CHECKING, KycStatus.MANUAL_REVIEW)).toBe(true);
    expect(canTransitionKycStatus(KycStatus.MANUAL_REVIEW, KycStatus.APPROVED)).toBe(true);
  });

  it('rejects invalid KYC transitions', () => {
    expect(() => assertKycStatusTransition(KycStatus.DRAFT, KycStatus.APPROVED)).toThrow(
      'Invalid KYC status transition: DRAFT -> APPROVED'
    );
  });
});
