import { KycStatus } from '@ivs/shared-types';
import { SellersService } from './sellers.service';

describe('SellersService', () => {
  it('backfills a draft KYC case when an existing seller has no KYC case', async () => {
    const seller = {
      id: 'seller-legacy-1',
      ownerUserId: 'owner-1',
      code: 'legacy-seller',
      displayName: 'Legacy Seller',
      status: 'ACTIVE',
      metadata: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    const backfilledCase = {
      id: 'kyc-case-1',
      sellerId: seller.id,
      status: KycStatus.DRAFT,
      submittedAt: null,
      reviewedAt: null,
      reviewerId: null,
      decisionNote: null,
      providerReference: null,
      riskScore: null,
      metadata: {
        backfilledBy: 'system:kyc-case-backfill',
        backfillReason: 'Existing seller was missing a KYC case'
      },
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const prisma = {
      seller: {
        findFirst: jest.fn().mockResolvedValue(seller)
      },
      sellerKycCase: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(backfilledCase)
      }
    };
    const auditLogger = {
      append: jest.fn().mockResolvedValue(undefined)
    };
    const service = new SellersService(prisma as any, auditLogger as any, {} as any);

    const status = await service.getKycStatus({ ownerUserId: 'owner-1' });

    expect(status).toMatchObject({
      sellerId: seller.id,
      status: KycStatus.DRAFT
    });
    expect(prisma.sellerKycCase.create).toHaveBeenCalledWith({
      data: {
        sellerId: seller.id,
        status: KycStatus.DRAFT,
        metadata: {
          backfilledBy: 'system:kyc-case-backfill',
          backfillReason: 'Existing seller was missing a KYC case'
        }
      }
    });
    expect(auditLogger.append).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'owner-1',
        action: 'SELLER_KYC_CASE_BACKFILLED',
        entityType: 'seller_kyc_case',
        entityId: backfilledCase.id
      })
    );
  });
});
