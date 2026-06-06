import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { KycStatus } from '@ivs/shared-types';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AUDIT_LOGGER } from '../qr-core/qr-core.tokens';
import { EKYC_PROVIDER, VnptOfficialApiPath } from './ekyc.provider';
import type { EKycProvider, EKycWebhookResult } from './ekyc.provider';
import { assertKycStatusTransition, canTransitionKycStatus } from './kyc-lifecycle';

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
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.ownerUserId);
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
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.ownerUserId);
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

  async createVnptKycSession(input: { ownerUserId: string; sellerId?: string }) {
    if (process.env.VNPT_EKYC_ENABLED !== 'true') {
      throw new ServiceUnavailableException('VNPT eKYC is disabled');
    }

    const seller = await this.resolveSeller(input);
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.ownerUserId);
    const currentStatus = kycCase.status as KycStatus;

    if (
      ![KycStatus.DRAFT, KycStatus.SUBMITTED, KycStatus.AUTO_CHECKING, KycStatus.NEED_MORE_INFO, KycStatus.REJECTED, KycStatus.EXPIRED].includes(
        currentStatus
      )
    ) {
      throw new BadRequestException(`VNPT eKYC session cannot be created from ${currentStatus}`);
    }

    const profile = await this.prisma.sellerProfile.findUnique({ where: { sellerId: seller.id } });
    const session = await this.ekycProvider.createSession({
      sellerId: seller.id,
      kycCaseId: kycCase.id,
      legalName: profile?.legalName ?? undefined,
      taxCode: profile?.taxCode ?? undefined,
      callbackUrl: process.env.VNPT_EKYC_CALLBACK_URL ?? '',
      returnUrl: process.env.VNPT_EKYC_RETURN_URL ?? ''
    });

    let activeCase = kycCase;
    if ([KycStatus.DRAFT, KycStatus.NEED_MORE_INFO, KycStatus.REJECTED, KycStatus.EXPIRED].includes(currentStatus)) {
      activeCase = await this.transitionKycCase({
        caseId: kycCase.id,
        fromStatus: currentStatus,
        toStatus: KycStatus.SUBMITTED,
        actorId: input.ownerUserId,
        decision: 'VNPT_EKYC_SESSION_REQUESTED',
        reason: 'Seller requested VNPT eKYC session'
      });
    }

    if ((activeCase.status as KycStatus) === KycStatus.SUBMITTED) {
      activeCase = await this.transitionKycCase({
        caseId: activeCase.id,
        fromStatus: KycStatus.SUBMITTED,
        toStatus: KycStatus.AUTO_CHECKING,
        actorId: input.ownerUserId,
        decision: 'VNPT_EKYC_SESSION_CREATED',
        reason: 'VNPT eKYC session created',
        metadata: mergeKycMetadata(activeCase.metadata, {
          vnpt: {
            sessionId: session.sessionId,
            sessionStatus: session.sdkAvailable === false ? 'SDK_WEB_UNAVAILABLE' : 'SESSION_CREATED',
            sessionCreatedAt: new Date().toISOString(),
            providerReference: session.providerReference,
            sdkAvailable: session.sdkAvailable ?? true,
            unavailableReason: session.unavailableReason
          }
        }),
        providerReference: session.providerReference
      });
    } else {
      activeCase = await this.prisma.sellerKycCase.update({
        where: { id: activeCase.id },
        data: {
          providerReference: session.providerReference,
          metadata: mergeKycMetadata(activeCase.metadata, {
            vnpt: {
              sessionId: session.sessionId,
              sessionStatus: session.sdkAvailable === false ? 'SDK_WEB_UNAVAILABLE' : 'SESSION_CREATED',
              sessionCreatedAt: new Date().toISOString(),
              providerReference: session.providerReference,
              sdkAvailable: session.sdkAvailable ?? true,
              unavailableReason: session.unavailableReason
            }
          }) as any
        }
      });
    }

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'VNPT_EKYC_SESSION_CREATED',
      entityType: 'seller_kyc_case',
      entityId: activeCase.id,
      after: {
        status: activeCase.status,
        provider: session.provider,
        providerReference: session.providerReference
      }
    });

    return {
      provider: session.provider,
      sessionId: session.sessionId,
      sessionUrl: session.sessionUrl,
      expiresAt: session.expiresAt,
      sdkAvailable: session.sdkAvailable ?? true,
      unavailableReason: session.unavailableReason,
      sdkConfig: session.sdkConfig,
      status: activeCase.status
    };
  }

  async validateSellerOwnership(input: { ownerUserId: string; sellerId: string }) {
    const seller = await this.prisma.seller.findUnique({
      where: { id: input.sellerId }
    });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    if (seller.ownerUserId !== input.ownerUserId) {
      throw new ForbiddenException('Seller ownership mismatch');
    }

    return seller;
  }

  async proxyVnptSdkRequest(vnptPath: VnptOfficialApiPath, request: Request): Promise<unknown> {
    const config = getVnptConfig();
    const url = `${config.baseUrl}${vnptPath}`;

    // Build headers - forward VNPT auth headers server-side
    const headers: Record<string, string> = {
      Authorization: `Bearer ${config.accessToken}`,
      'Token-id': config.tokenId,
      'Token-key': config.tokenKey
    };

    // Forward content-type from original request (may be multipart/form-data)
    const contentType = request.header('content-type');
    if (contentType) {
      headers['content-type'] = contentType;
    }

    // For multipart/form-data, we need to forward the raw body
    const isMultipart = contentType?.includes('multipart/form-data');

    const fetchOptions: RequestInit = {
      method: 'POST',
      headers
    };

    if (isMultipart) {
      // For multipart, forward raw body as-is
      const rawBody = (request as any).rawBody || request.body;
      fetchOptions.body = rawBody;
    } else {
      // For JSON, stringify the body
      fetchOptions.body = JSON.stringify(request.body);
    }

    const response = await fetch(url, fetchOptions);

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: 'VNPT SDK proxy request failed',
        endpoint: vnptPath,
        statusCode: response.status
      });
    }

    return payload;
  }

  async submitVnptKycResult(input: { ownerUserId: string; sellerId?: string; sessionId?: string; result: unknown }) {
    if (typeof input.sessionId !== 'string' || input.sessionId.trim().length === 0) {
      throw new BadRequestException('VNPT sessionId is required');
    }

    const seller = await this.resolveSeller(input);
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.ownerUserId);
    const metadata = asRecord(kycCase.metadata);
    const vnpt = asRecord(metadata.vnpt);
    const expectedSessionId = typeof vnpt.sessionId === 'string' ? vnpt.sessionId : undefined;

    if (expectedSessionId && expectedSessionId !== input.sessionId) {
      throw new BadRequestException('VNPT sessionId does not match current KYC session');
    }

    const summary = summarizeVnptSdkResult(input.result);
    const nextStatus = summary.verified ? KycStatus.MANUAL_REVIEW : KycStatus.NEED_MORE_INFO;
    const mergedMetadata = mergeKycMetadata(kycCase.metadata, {
      vnpt: {
        sessionId: input.sessionId,
        sessionStatus: summary.verified ? 'APPROVED' : 'NEED_MORE_INFO',
        providerStatus: summary.verified ? 'VERIFIED' : 'NEED_MORE_INFO',
        sdkResultReceivedAt: new Date().toISOString(),
        sdkResultRedacted: true,
        sdkResultSummary: summary
      }
    });

    let updated = kycCase;
    if (canTransitionKycStatus(kycCase.status as KycStatus, nextStatus)) {
      updated = await this.transitionKycCase({
        caseId: kycCase.id,
        fromStatus: kycCase.status as KycStatus,
        toStatus: nextStatus,
        actorId: 'system:vnpt-sdk-web',
        decision: summary.verified ? 'VNPT_SDK_WEB_VERIFIED' : 'VNPT_SDK_WEB_NEEDS_MORE_INFO',
        reason: summary.reasonCodes.join(', ') || undefined,
        metadata: mergedMetadata,
        providerReference: input.sessionId,
        riskScore: summary.riskScore
      });
    } else {
      updated = await this.prisma.sellerKycCase.update({
        where: { id: kycCase.id },
        data: {
          providerReference: input.sessionId,
          riskScore: summary.riskScore ?? kycCase.riskScore,
          metadata: mergedMetadata as any
        }
      });
    }

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'VNPT_SDK_WEB_RESULT_RECEIVED',
      entityType: 'seller_kyc_case',
      entityId: updated.id,
      after: {
        status: updated.status,
        sessionId: input.sessionId,
        verified: summary.verified,
        rawResultRedacted: true
      }
    });

    return {
      provider: 'vnpt',
      sessionId: input.sessionId,
      status: updated.status,
      accepted: true,
      rawResultRedacted: true,
      summary
    };
  }

  async getKycStatus(input: { ownerUserId: string; sellerId?: string }) {
    const seller = await this.resolveSeller(input);
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.ownerUserId);
    const metadata = asRecord(kycCase.metadata);
    const vnpt = asRecord(metadata.vnpt);

    return {
      sellerId: seller.id,
      status: kycCase.status,
      submittedAt: kycCase.submittedAt,
      reviewedAt: kycCase.reviewedAt,
      provider: vnpt.sessionId ? 'vnpt' : undefined,
      providerStatus: typeof vnpt.providerStatus === 'string' ? vnpt.providerStatus : undefined,
      sessionStatus: typeof vnpt.sessionStatus === 'string' ? vnpt.sessionStatus : undefined,
      sdkAvailable: typeof vnpt.sdkAvailable === 'boolean' ? vnpt.sdkAvailable : undefined,
      unavailableReason: typeof vnpt.unavailableReason === 'string' ? vnpt.unavailableReason : undefined,
      lastTechnicalErrorAt: typeof vnpt.lastTechnicalErrorAt === 'string' ? vnpt.lastTechnicalErrorAt : undefined,
      needMoreInfoReason: kycCase.status === KycStatus.NEED_MORE_INFO ? kycCase.decisionNote : undefined
    };
  }

  async adminGetSellerKyc(input: { sellerId: string; actorId: string }) {
    const seller = await this.prisma.seller.findUnique({ where: { id: input.sellerId } });
    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    const profile = await this.prisma.sellerProfile.findUnique({ where: { sellerId: seller.id } });
    const kycCase = await this.getOrCreateLatestKycCase(seller.id, input.actorId);
    const documents = await this.prisma.sellerDocument.findMany({ where: { sellerId: seller.id, kycCaseId: kycCase.id } });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'ADMIN_SELLER_KYC_ACCESSED',
      entityType: 'seller_kyc_case',
      entityId: kycCase.id
    });

    return {
      seller: {
        id: seller.id,
        code: seller.code,
        displayName: seller.displayName,
        ownerUserId: seller.ownerUserId,
        status: seller.status
      },
      profile,
      kycCase: {
        id: kycCase.id,
        sellerId: kycCase.sellerId,
        status: kycCase.status,
        submittedAt: kycCase.submittedAt,
        reviewedAt: kycCase.reviewedAt,
        reviewerId: kycCase.reviewerId,
        decisionNote: kycCase.decisionNote,
        providerReference: kycCase.providerReference,
        riskScore: kycCase.riskScore,
        metadata: redactKycMetadata(kycCase.metadata)
      },
      documents: documents.map((document) => ({
        id: document.id,
        documentType: document.documentType,
        storageKey: document.storageKey,
        checksum: document.checksum,
        status: document.status,
        metadata: document.metadata,
        createdAt: document.createdAt
      }))
    };
  }

  async handleVnptWebhook(input: { payload: unknown; payloadText: string; signature?: string }) {
    if (process.env.VNPT_EKYC_ENABLED !== 'true') {
      throw new ServiceUnavailableException('VNPT eKYC is disabled');
    }

    assertValidVnptWebhookSignature(input.payloadText, input.signature);

    const result = this.ekycProvider.parseWebhook(input.payload);
    const eventId = result.eventId ?? createHash('sha256').update(input.payloadText, 'utf8').digest('hex');
    const payloadHash = createHash('sha256').update(input.payloadText, 'utf8').digest('hex');

    await this.prisma.webhookEvent.upsert({
      where: {
        provider_eventId: {
          provider: 'vnpt-ekyc',
          eventId
        }
      },
      create: {
        provider: 'vnpt-ekyc',
        eventType: 'ekyc.result',
        eventId,
        payloadHash,
        status: 'RECEIVED',
        metadata: {
          providerReference: result.providerReference,
          sessionId: result.sessionId,
          status: result.status
        } as any
      },
      update: {
        payloadHash,
        status: 'RECEIVED',
        metadata: {
          providerReference: result.providerReference,
          sessionId: result.sessionId,
          status: result.status
        } as any
      }
    });

    const kycCase = await this.findKycCaseForVnptResult(result);
    if (!kycCase) {
      await this.prisma.webhookEvent.update({
        where: {
          provider_eventId: {
            provider: 'vnpt-ekyc',
            eventId
          }
        },
        data: {
          status: 'IGNORED',
          processedAt: new Date(),
          metadata: {
            providerReference: result.providerReference,
            sessionId: result.sessionId,
            status: result.status,
            reason: 'KYC case not found'
          } as any
        }
      });
      throw new NotFoundException('KYC case not found for VNPT webhook');
    }

    const nextStatus = getKycStatusFromVnptResult(result.status);
    const metadata = mergeKycMetadata(kycCase.metadata, {
      vnpt: {
        sessionId: result.sessionId,
        providerReference: result.providerReference,
        providerStatus: result.status,
        reason: result.reason,
        checks: result.checks,
        lastWebhookAt: new Date().toISOString(),
        lastTechnicalErrorAt: result.status === 'TECHNICAL_ERROR' ? new Date().toISOString() : undefined
      }
    });

    let updated = kycCase;
    if (nextStatus && canTransitionKycStatus(kycCase.status as KycStatus, nextStatus)) {
      updated = await this.transitionKycCase({
        caseId: kycCase.id,
        fromStatus: kycCase.status as KycStatus,
        toStatus: nextStatus,
        actorId: 'system:vnpt-ekyc',
        decision: `VNPT_EKYC_${result.status}`,
        reason: result.reason,
        metadata,
        providerReference: result.providerReference,
        riskScore: result.riskScore
      });
    } else {
      updated = await this.prisma.sellerKycCase.update({
        where: { id: kycCase.id },
        data: {
          providerReference: result.providerReference ?? kycCase.providerReference,
          riskScore: result.riskScore ?? kycCase.riskScore,
          metadata: metadata as any
        }
      });
    }

    await this.prisma.webhookEvent.update({
      where: {
        provider_eventId: {
          provider: 'vnpt-ekyc',
          eventId
        }
      },
      data: {
        status: 'PROCESSED',
        processedAt: new Date()
      }
    });

    await this.auditLogger.append({
      actorId: 'system:vnpt-ekyc',
      action: 'VNPT_EKYC_WEBHOOK_PROCESSED',
      entityType: 'seller_kyc_case',
      entityId: updated.id,
      after: {
        status: updated.status,
        providerStatus: result.status,
        providerReference: result.providerReference
      }
    });

    return {
      processed: true,
      kycCaseId: updated.id,
      status: updated.status,
      providerStatus: result.status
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

  private async getOrCreateLatestKycCase(sellerId: string, actorId: string) {
    const kycCase = await this.prisma.sellerKycCase.findFirst({
      where: { sellerId },
      orderBy: { createdAt: 'desc' }
    });

    if (kycCase) {
      return kycCase;
    }

    const created = await this.prisma.sellerKycCase.create({
      data: {
        sellerId,
        status: KycStatus.DRAFT as any,
        metadata: {
          backfilledBy: 'system:kyc-case-backfill',
          backfillReason: 'Existing seller was missing a KYC case'
        } as any
      }
    });

    await this.auditLogger.append({
      actorId,
      action: 'SELLER_KYC_CASE_BACKFILLED',
      entityType: 'seller_kyc_case',
      entityId: created.id,
      after: {
        sellerId,
        status: created.status
      }
    });

    return created;
  }

  private async findKycCaseForVnptResult(result: EKycWebhookResult) {
    const providerReferences = [result.providerReference, result.sessionId].filter(
      (value): value is string => typeof value === 'string' && value.length > 0
    );

    if (providerReferences.length > 0) {
      const kycCase = await this.prisma.sellerKycCase.findFirst({
        where: { providerReference: { in: providerReferences } },
        orderBy: { createdAt: 'desc' }
      });
      if (kycCase) {
        return kycCase;
      }
    }

    if (result.sellerId) {
      return this.prisma.sellerKycCase.findFirst({
        where: { sellerId: result.sellerId },
        orderBy: { createdAt: 'desc' }
      });
    }

    return null;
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

type VnptSdkResultSummary = {
  verified: boolean;
  riskScore?: number;
  reasonCodes: string[];
  topLevelKeys: string[];
  hasOcrData: boolean;
  hasSignedData: boolean;
  hasRawDocumentImage: boolean;
  hasRawFaceImage: boolean;
  ocrStatus?: string;
  documentFrontLiveness?: string;
  documentBackLiveness?: string;
  faceLiveness?: string;
  maskedFace?: string;
  compareStatus?: string;
  compareProbability?: number;
};

function summarizeVnptSdkResult(result: unknown): VnptSdkResultSummary {
  const root = asRecord(result);
  const ocr = firstRecord(root, ['ocr', 'ocr_front', 'ocrFront', 'data']);
  const livenessCardFront = firstRecord(root, ['liveness_card_front', 'livenessCardFront', 'card_front']);
  const livenessCardBack = firstRecord(root, ['liveness_card_back', 'livenessCardBack', 'card_back']);
  const livenessFace = firstRecord(root, ['liveness_face', 'livenessFace', 'face_liveness']);
  const maskedFace = firstRecord(root, ['masked', 'masked_face', 'maskedFace']);
  const compare = firstRecord(root, ['compare', 'compare_face', 'compareFace']);

  const ocrStatus = firstString(ocr, ['msg', 'status', 'message', 'code']);
  const documentFrontLiveness = firstString(livenessCardFront, ['liveness', 'status', 'msg']);
  const documentBackLiveness = firstString(livenessCardBack, ['liveness', 'status', 'msg']);
  const faceLiveness = firstString(livenessFace, ['liveness', 'status', 'msg']);
  const maskedFaceStatus =
    firstNestedString(maskedFace, [['object', 'masked']]) ?? firstString(maskedFace, ['masked', 'status', 'msg']);
  const compareStatus = firstString(compare, ['msg', 'result', 'status', 'message']);
  const compareProbability = firstNumber(compare, ['prob', 'probability', 'similarity', 'score']);

  const hasOcrData = Object.keys(ocr).length > 0;
  const hasCompareData = Object.keys(compare).length > 0;
  const hasRawDocumentImage = hasRawImageValue(root, ['doc', 'document', 'card', 'front', 'back']);
  const hasRawFaceImage = hasRawImageValue(root, ['face', 'portrait', 'selfie']);
  const hasSignedData = hasAnyKey(root, ['dataBase64', 'dataSign', 'signature', 'hash']);

  const ocrOk = hasOcrData && isOkStatus(ocrStatus);
  const frontLivenessOk = Object.keys(livenessCardFront).length > 0 && isSuccessStatus(documentFrontLiveness);
  const backLivenessOk = Object.keys(livenessCardBack).length > 0 && isSuccessStatus(documentBackLiveness);
  const faceLivenessOk = Object.keys(livenessFace).length > 0 && isSuccessStatus(faceLiveness);
  const maskedFaceOk = Object.keys(maskedFace).length > 0 && !isMaskedFaceRejected(maskedFaceStatus);
  const compareOk =
    hasCompareData &&
    (isMatchStatus(compareStatus) || (typeof compareProbability === 'number' && compareProbability >= 90));

  const reasonCodes: string[] = [];
  if (!ocrOk) reasonCodes.push(hasOcrData ? 'OCR_NOT_OK' : 'OCR_MISSING');
  if (!frontLivenessOk) reasonCodes.push('DOCUMENT_FRONT_LIVENESS_NOT_OK');
  if (!backLivenessOk) reasonCodes.push('DOCUMENT_BACK_LIVENESS_NOT_OK');
  if (!faceLivenessOk) reasonCodes.push('FACE_LIVENESS_NOT_OK');
  if (!maskedFaceOk) reasonCodes.push('MASKED_FACE_NOT_OK');
  if (!compareOk) reasonCodes.push(hasCompareData ? 'FACE_COMPARE_NOT_MATCH' : 'FACE_COMPARE_MISSING');

  const verified =
    ocrOk &&
    frontLivenessOk &&
    backLivenessOk &&
    faceLivenessOk &&
    maskedFaceOk &&
    compareOk;

  return stripUndefined({
    verified,
    riskScore: typeof compareProbability === 'number' ? clampRiskScore(100 - compareProbability) : undefined,
    reasonCodes,
    topLevelKeys: Object.keys(root).slice(0, 50).sort(),
    hasOcrData,
    hasSignedData,
    hasRawDocumentImage,
    hasRawFaceImage,
    ocrStatus,
    documentFrontLiveness,
    documentBackLiveness,
    faceLiveness,
    maskedFace: maskedFaceStatus,
    compareStatus,
    compareProbability
  }) as VnptSdkResultSummary;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function firstRecord(root: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  for (const key of keys) {
    const candidate = asRecord(root[key]);
    if (Object.keys(candidate).length > 0) {
      return candidate;
    }
  }
  return {};
}

function firstString(root: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = root[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
  }
  return undefined;
}

function firstNestedString(root: Record<string, unknown>, paths: string[][]): string | undefined {
  for (const path of paths) {
    let current: unknown = root;
    for (const segment of path) {
      current = asRecord(current)[segment];
    }
    if (typeof current === 'string' && current.trim().length > 0) {
      return current.trim();
    }
    if (typeof current === 'number' || typeof current === 'boolean') {
      return String(current);
    }
  }
  return undefined;
}

function firstNumber(root: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = root[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return undefined;
}

function isOkStatus(value?: string): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return ['ok', 'success', 'valid', 'verified', 'matched', 'match', 'true', '1', '200'].includes(normalized);
}

function isSuccessStatus(value?: string): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return ['success', 'ok', 'valid', 'true', '1', '200', 'pass', 'passed'].includes(normalized);
}

function isMatchStatus(value?: string): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return ['match', 'matched', 'same', 'success', 'ok', 'true', '1', '200'].includes(normalized);
}

function isMaskedFaceRejected(value?: string): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return ['yes', 'true', '1', 'masked', 'fail', 'failed', 'error'].includes(normalized);
}

function hasRawImageValue(value: unknown, keyHints: string[]): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => hasRawImageValue(entry, keyHints));
  }
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return Object.entries(value as Record<string, unknown>).some(([key, entryValue]) => {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    const keyLooksLikeImage =
      keyHints.some((hint) => normalizedKey.includes(hint)) &&
      (normalizedKey.includes('base64') || normalizedKey.includes('image') || normalizedKey.includes('img'));
    const valueLooksLikeImage =
      typeof entryValue === 'string' &&
      entryValue.length > 100 &&
      (/^data:image\//i.test(entryValue) || /^[a-z0-9+/=\r\n]+$/i.test(entryValue));

    return (keyLooksLikeImage && typeof entryValue === 'string') || valueLooksLikeImage || hasRawImageValue(entryValue, keyHints);
  });
}

function hasAnyKey(value: unknown, keys: string[]): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => hasAnyKey(entry, keys));
  }
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return Object.entries(value as Record<string, unknown>).some(
    ([key, entryValue]) => keys.includes(key) || hasAnyKey(entryValue, keys)
  );
}

function clampRiskScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function mergeKycMetadata(existing: unknown, patch: Record<string, unknown>) {
  const current = asRecord(existing);
  const next = { ...current };

  for (const [key, value] of Object.entries(patch)) {
    next[key] = mergeRecord(asRecord(current[key]), asRecord(value));
  }

  return stripUndefined(next);
}

function mergeRecord(left: Record<string, unknown>, right: Record<string, unknown>) {
  return stripUndefined({ ...left, ...right });
}

function stripUndefined(value: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(value).filter(([, entryValue]) => entryValue !== undefined));
}

function redactKycMetadata(metadata: unknown) {
  const current = asRecord(metadata);
  return stripSecrets(current);
}

function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripSecrets);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !isSecretMetadataKey(key))
      .map(([key, entryValue]) => [key, stripSecrets(entryValue)])
  );
}

function isSecretMetadataKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    normalized.includes('secret') ||
    normalized.includes('tokenkey') ||
    normalized.includes('tokenid') ||
    normalized.includes('accesstoken') ||
    normalized.includes('authorization') ||
    normalized.includes('publickeyca')
  );
}

function getKycStatusFromVnptResult(status: EKycWebhookResult['status']): KycStatus | undefined {
  if (status === 'VERIFIED') {
    return KycStatus.MANUAL_REVIEW;
  }
  if (status === 'REJECTED') {
    return KycStatus.REJECTED;
  }
  if (status === 'NEED_MORE_INFO') {
    return KycStatus.NEED_MORE_INFO;
  }

  return undefined;
}

function assertValidVnptWebhookSignature(payloadText: string, signature: string | undefined): void {
  const secret = process.env.VNPT_EKYC_WEBHOOK_SECRET;
  if (!secret) {
    throw new ServiceUnavailableException('VNPT_EKYC_WEBHOOK_SECRET is required');
  }

  const expectedHex = createHmacDigest(payloadText, secret, 'hex');
  const expectedBase64 = createHmacDigest(payloadText, secret, 'base64');
  const normalizedSignature = (signature ?? '').replace(/^sha256=/i, '').trim();

  if (!normalizedSignature || (!safeCompare(normalizedSignature, expectedHex) && !safeCompare(normalizedSignature, expectedBase64))) {
    throw new ForbiddenException('Invalid VNPT eKYC webhook signature');
  }
}

function createHmacDigest(payloadText: string, secret: string, encoding: 'hex' | 'base64') {
  return createHmac('sha256', secret).update(payloadText, 'utf8').digest(encoding);
}

function safeCompare(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

interface VnptConfig {
  baseUrl: string;
  tokenId: string;
  tokenKey: string;
  accessToken: string;
}

function getVnptConfig(): VnptConfig {
  const baseUrl = process.env.VNPT_EKYC_API_BASE_URL?.replace(/\/+$/, '');
  const tokenId = process.env.VNPT_EKYC_TOKEN_ID?.trim();
  const tokenKey = process.env.VNPT_EKYC_TOKEN_KEY?.trim();
  const accessToken = process.env.VNPT_EKYC_ACCESS_TOKEN?.trim();

  if (!baseUrl || !tokenId || !tokenKey || !accessToken) {
    throw new ServiceUnavailableException('VNPT eKYC is not fully configured');
  }

  return {
    baseUrl,
    tokenId,
    tokenKey,
    accessToken
  };
}
