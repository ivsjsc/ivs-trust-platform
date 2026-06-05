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

  it('redacts VNPT SDK result and moves a passing session to manual review', async () => {
    const seller = {
      id: 'seller-1',
      ownerUserId: 'owner-1',
      code: 'seller-one',
      displayName: 'Seller One',
      status: 'ACTIVE',
      metadata: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    const kycCase = {
      id: 'kyc-case-1',
      sellerId: seller.id,
      status: KycStatus.AUTO_CHECKING,
      submittedAt: new Date(),
      reviewedAt: null,
      reviewerId: null,
      decisionNote: null,
      providerReference: 'session-1',
      riskScore: null,
      metadata: {
        vnpt: {
          sessionId: 'session-1'
        }
      },
      createdAt: new Date(),
      updatedAt: new Date()
    };
    const updatedCase = {
      ...kycCase,
      status: KycStatus.MANUAL_REVIEW,
      metadata: {}
    };
    const rawImage = `data:image/jpeg;base64,${'a'.repeat(180)}`;
    const sensitiveId = 'SENSITIVE_ID_SHOULD_NOT_PERSIST';
    const sensitiveName = 'SENSITIVE_NAME_SHOULD_NOT_PERSIST';
    const sensitiveToken = 'SENSITIVE_TOKEN_SHOULD_NOT_PERSIST';
    const prisma = {
      seller: {
        findFirst: jest.fn().mockResolvedValue(seller)
      },
      sellerKycCase: {
        findFirst: jest.fn().mockResolvedValue(kycCase),
        update: jest.fn().mockResolvedValue(updatedCase)
      },
      sellerKycDecision: {
        create: jest.fn().mockResolvedValue({})
      }
    };
    const auditLogger = {
      append: jest.fn().mockResolvedValue(undefined)
    };
    const service = new SellersService(prisma as any, auditLogger as any, {} as any);

    const result = await service.submitVnptKycResult({
      ownerUserId: 'owner-1',
      sessionId: 'session-1',
      result: {
        token: sensitiveToken,
        base64_doc_img: rawImage,
        base64_face_img: rawImage,
        ocr: {
          msg: 'OK',
          id: sensitiveId,
          name: sensitiveName
        },
        liveness_card_front: { liveness: 'success' },
        liveness_card_back: { liveness: 'success' },
        liveness_face: { liveness: 'success' },
        masked: { object: { masked: 'no' } },
        compare: { msg: 'MATCH', prob: 98.4 }
      }
    });

    expect(result).toMatchObject({
      provider: 'vnpt',
      sessionId: 'session-1',
      status: KycStatus.MANUAL_REVIEW,
      accepted: true,
      rawResultRedacted: true,
      summary: {
        verified: true,
        hasRawDocumentImage: true,
        hasRawFaceImage: true,
        hasOcrData: true
      }
    });
    expect(prisma.sellerKycCase.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: KycStatus.MANUAL_REVIEW,
          metadata: expect.objectContaining({
            vnpt: expect.objectContaining({
              sdkResultRedacted: true,
              sdkResultSummary: expect.objectContaining({
                verified: true,
                compareProbability: 98.4
              })
            })
          })
        })
      })
    );

    const persistedMetadata = JSON.stringify(prisma.sellerKycCase.update.mock.calls[0][0].data.metadata);
    expect(persistedMetadata).not.toContain(rawImage);
    expect(persistedMetadata).not.toContain(sensitiveId);
    expect(persistedMetadata).not.toContain(sensitiveName);
    expect(persistedMetadata).not.toContain(sensitiveToken);
  });
});
