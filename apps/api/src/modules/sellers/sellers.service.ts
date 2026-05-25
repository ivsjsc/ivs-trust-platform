import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { KycStatus } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AUDIT_LOGGER } from '../qr-core/qr-core.tokens';
import { EKYC_PROVIDER } from './ekyc.provider';
import type { EKycProvider } from './ekyc.provider';
import { assertKycStatusTransition } from './kyc-lifecycle';

interface SellerProfileInput {
  sellerType?: string;
  legalName?: string;
  taxCode?: string;
  countryCode?: string;
  businessAddress?: Record<string, unknown>;
  contactEmail?: string;
  contactPhone?: string;
  metadata?: Record<string, unknown>;
}

interface SellerDocumentInput {
  documentType: string;
  storageKey: string;
  checksum?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class SellersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
    @Inject(EKYC_PROVIDER) private readonly ekycProvider: EKycProvider
  ) {}

  async register(input: {
    ownerUserId: string;
    code?: string;
    displayName: string;
    profile?: SellerProfileInput;
  }) {
    const seller = await this.prisma.seller.create({
      data: {
        ownerUserId: input.ownerUserId,
        code: input.code ?? `seller-${Date.now()}`,
        displayName: input.displayName
      }
    });

    await this.prisma.sellerProfile.create({
      data: {
        sellerId: seller.id,
        sellerType: input.profile?.sellerType,
        legalName: input.profile?.legalName,
        taxCode: input.profile?.taxCode,
        countryCode: input.profile?.countryCode,
        businessAddress: input.profile?.businessAddress as any,
        contactEmail: input.profile?.contactEmail,
        contactPhone: input.profile?.contactPhone,
        metadata: input.profile?.metadata as any
      }
    });

    const kycCase = await this.prisma.sellerKycCase.create({
      data: {
        sellerId: seller.id,
        status: KycStatus.DRAFT as any
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'SELLER_REGISTER',
      entityType: 'seller',
      entityId: seller.id,
      after: { status: seller.status, kycCaseId: kycCase.id }
    });

    return this.getSellerByIdForResponse(seller.id);
  }

  async getMe(input: { ownerUserId: string; sellerId?: string }) {
    const seller = await this.resolveSeller(input);

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'SELLER_PROFILE_ACCESSED',
      entityType: 'seller',
      entityId: seller.id
    });

    return this.getSellerByIdForResponse(seller.id);
  }

  async updateProfile(input: { ownerUserId: string; sellerId?: string; profile: SellerProfileInput }) {
    const seller = await this.resolveSeller(input);
    const before = await this.prisma.sellerProfile.findUnique({ where: { sellerId: seller.id } });
    const profile = await this.prisma.sellerProfile.upsert({
      where: { sellerId: seller.id },
      create: {
        sellerId: seller.id,
        sellerType: input.profile.sellerType,
        legalName: input.profile.legalName,
        taxCode: input.profile.taxCode,
        countryCode: input.profile.countryCode,
        businessAddress: input.profile.businessAddress as any,
        contactEmail: input.profile.contactEmail,
        contactPhone: input.profile.contactPhone,
        metadata: input.profile.metadata as any
      },
      update: {
        sellerType: input.profile.sellerType,
        legalName: input.profile.legalName,
        taxCode: input.profile.taxCode,
        countryCode: input.profile.countryCode,
        businessAddress: input.profile.businessAddress as any,
        contactEmail: input.profile.contactEmail,
        contactPhone: input.profile.contactPhone,
        metadata: input.profile.metadata as any
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'SELLER_PROFILE_UPDATED',
      entityType: 'seller',
      entityId: seller.id,
      before: before ? sanitizeProfile(before) : undefined,
      after: sanitizeProfile(profile)
    });

    return this.getSellerByIdForResponse(seller.id);
  }

  async submitKyc(input: { ownerUserId: string; sellerId?: string; documents?: SellerDocumentInput[] }) {
    const seller = await this.resolveSeller(input);
    const kycCase = await this.getLatestKycCase(seller.id);
    const fromStatus = kycCase.status as KycStatus;

    if (![KycStatus.DRAFT, KycStatus.NEED_MORE_INFO, KycStatus.REJECTED, KycStatus.EXPIRED].includes(fromStatus)) {
      throw new BadRequestException(`KYC case cannot be submitted from ${fromStatus}`);
    }

    const submitted = await this.transitionKycCase({
      caseId: kycCase.id,
      fromStatus,
      toStatus: KycStatus.SUBMITTED,
      actorId: input.ownerUserId,
      decision: 'SELLER_SUBMIT',
      reason: 'Seller submitted KYC'
    });

    for (const document of input.documents ?? []) {
      await this.prisma.sellerDocument.create({
        data: {
          sellerId: seller.id,
          kycCaseId: submitted.id,
          documentType: document.documentType,
          storageKey: document.storageKey,
          checksum: document.checksum,
          metadata: document.metadata as any
        }
      });
    }

    const autoChecking = await this.transitionKycCase({
      caseId: submitted.id,
      fromStatus: KycStatus.SUBMITTED,
      toStatus: KycStatus.AUTO_CHECKING,
      actorId: input.ownerUserId,
      decision: 'AUTO_CHECK_START',
      reason: 'KYC auto check started'
    });
    const profile = await this.prisma.sellerProfile.findUnique({ where: { sellerId: seller.id } });
    const documents = await this.prisma.sellerDocument.findMany({ where: { sellerId: seller.id, kycCaseId: submitted.id } });
    const result = await this.ekycProvider.verify({
      sellerId: seller.id,
      legalName: profile?.legalName ?? undefined,
      taxCode: profile?.taxCode ?? undefined,
      documentTypes: documents.map((document) => document.documentType)
    });
    const nextStatus = result.verified ? KycStatus.MANUAL_REVIEW : KycStatus.NEED_MORE_INFO;

    await this.transitionKycCase({
      caseId: autoChecking.id,
      fromStatus: KycStatus.AUTO_CHECKING,
      toStatus: nextStatus,
      actorId: 'system:mock-ekyc',
      decision: result.verified ? 'AUTO_CHECK_PASSED' : 'AUTO_CHECK_NEEDS_MORE_INFO',
      reason: result.verified ? 'Mock eKYC passed; manual review required' : 'Mock eKYC requires more information',
      metadata: {
        verified: result.verified,
        riskScore: result.riskScore,
        checks: result.checks,
        providerReference: result.providerReference,
        rawResponse: result.rawResponse
      },
      providerReference: result.providerReference,
      riskScore: result.riskScore
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'SELLER_SUBMIT_KYC',
      entityType: 'seller_kyc_case',
      entityId: submitted.id,
      after: { status: nextStatus, providerReference: result.providerReference }
    });

    return this.getKyc(input);
  }

  async getKyc(input: { ownerUserId: string; sellerId?: string }) {
    const seller = await this.resolveSeller(input);
    const kycCase = await this.getLatestKycCase(seller.id);
    const documents = await this.prisma.sellerDocument.findMany({ where: { sellerId: seller.id, kycCaseId: kycCase.id } });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'SELLER_KYC_ACCESSED',
      entityType: 'seller_kyc_case',
      entityId: kycCase.id
    });

    return {
      status: kycCase.status,
      submittedAt: kycCase.submittedAt,
      reviewedAt: kycCase.reviewedAt,
      needMoreInfoReason: kycCase.status === KycStatus.NEED_MORE_INFO ? kycCase.decisionNote : undefined,
      documents: documents.map((document) => ({
        documentType: document.documentType,
        status: document.status,
        createdAt: document.createdAt
      }))
    };
  }

  async adminDecision(input: {
    caseId: string;
    actorId: string;
    toStatus: KycStatus.APPROVED | KycStatus.REJECTED | KycStatus.NEED_MORE_INFO | KycStatus.SUSPENDED;
    decision: string;
    reason?: string;
  }) {
    const kycCase = await this.prisma.sellerKycCase.findUnique({ where: { id: input.caseId } });

    if (!kycCase) {
      throw new NotFoundException('KYC case not found');
    }

    const updated = await this.transitionKycCase({
      caseId: input.caseId,
      fromStatus: kycCase.status as KycStatus,
      toStatus: input.toStatus,
      actorId: input.actorId,
      decision: input.decision,
      reason: input.reason
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: `SELLER_KYC_${input.toStatus}`,
      entityType: 'seller_kyc_case',
      entityId: input.caseId,
      before: { status: kycCase.status },
      after: { status: updated.status },
      reason: input.reason
    });

    return {
      id: updated.id,
      sellerId: updated.sellerId,
      status: updated.status,
      reviewedAt: updated.reviewedAt,
      decisionNote: updated.decisionNote
    };
  }

  private async transitionKycCase(input: {
    caseId: string;
    fromStatus: KycStatus;
    toStatus: KycStatus;
    actorId: string;
    decision: string;
    reason?: string;
    metadata?: Record<string, unknown>;
    providerReference?: string;
    riskScore?: number;
  }) {
    assertKycStatusTransition(input.fromStatus, input.toStatus);
    const reviewed = [KycStatus.APPROVED, KycStatus.REJECTED, KycStatus.NEED_MORE_INFO, KycStatus.SUSPENDED].includes(
      input.toStatus
    );
    const updated = await this.prisma.sellerKycCase.update({
      where: { id: input.caseId },
      data: {
        status: input.toStatus as any,
        submittedAt: input.toStatus === KycStatus.SUBMITTED ? new Date() : undefined,
        reviewedAt: reviewed ? new Date() : undefined,
        reviewerId: reviewed ? input.actorId : undefined,
        decisionNote: input.reason,
        providerReference: input.providerReference,
        riskScore: input.riskScore,
        metadata: input.metadata as any
      }
    });

    await this.prisma.sellerKycDecision.create({
      data: {
        caseId: input.caseId,
        fromStatus: input.fromStatus as any,
        toStatus: input.toStatus as any,
        decision: input.decision,
        reason: input.reason,
        actorId: input.actorId,
        metadata: input.metadata as any
      }
    });

    return updated;
  }

  private async resolveSeller(input: { ownerUserId: string; sellerId?: string }) {
    const seller = input.sellerId
      ? await this.prisma.seller.findUnique({ where: { id: input.sellerId } })
      : await this.prisma.seller.findFirst({ where: { ownerUserId: input.ownerUserId }, orderBy: { createdAt: 'desc' } });

    if (!seller || seller.ownerUserId !== input.ownerUserId) {
      throw new NotFoundException('Seller profile not found');
    }

    return seller;
  }

  private async getLatestKycCase(sellerId: string) {
    const kycCase = await this.prisma.sellerKycCase.findFirst({
      where: { sellerId },
      orderBy: { createdAt: 'desc' }
    });

    if (!kycCase) {
      throw new NotFoundException('KYC case not found');
    }

    return kycCase;
  }

  private async getSellerByIdForResponse(sellerId: string) {
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    const profile = await this.prisma.sellerProfile.findUnique({ where: { sellerId } });
    const kycCase = await this.prisma.sellerKycCase.findFirst({ where: { sellerId }, orderBy: { createdAt: 'desc' } });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    return {
      id: seller.id,
      code: seller.code,
      displayName: seller.displayName,
      status: seller.status,
      profile: profile ? sanitizeProfile(profile) : undefined,
      kycStatus: kycCase?.status ?? KycStatus.DRAFT,
      createdAt: seller.createdAt
    };
  }
}

function sanitizeProfile(profile: {
  sellerType: string | null;
  legalName: string | null;
  taxCode: string | null;
  countryCode: string | null;
  businessAddress: unknown;
  contactEmail: string | null;
  contactPhone: string | null;
  metadata: unknown;
}) {
  return {
    sellerType: profile.sellerType,
    legalName: profile.legalName,
    taxCode: maskTaxCode(profile.taxCode),
    countryCode: profile.countryCode,
    businessAddress: profile.businessAddress,
    contactEmail: profile.contactEmail,
    contactPhone: profile.contactPhone,
    metadata: profile.metadata
  };
}

function maskTaxCode(taxCode: string | null): string | null {
  if (!taxCode) {
    return taxCode;
  }

  return taxCode.length <= 4 ? '***' : `***${taxCode.slice(-4)}`;
}
