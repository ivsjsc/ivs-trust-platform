import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { ModerationStatus, ProductStatus } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { AUDIT_LOGGER } from '../qr-core/qr-core.tokens';
import type { AivyAiModerationProvider } from './aivy-ai-moderation.provider';
import { assertModerationStatusTransition } from './moderation-lifecycle';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productsService: ProductsService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
    @Inject('AIVY_AI_MODERATION_PROVIDER') private readonly aiProvider: AivyAiModerationProvider
  ) {}

  async listCases() {
    return this.prisma.moderationCase.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async getCase(id: string) {
    const moderationCase = await this.prisma.moderationCase.findUnique({ where: { id } });

    if (!moderationCase) {
      throw new NotFoundException('Moderation case not found');
    }

    const steps = await this.prisma.moderationStep.findMany({ where: { caseId: id }, orderBy: { createdAt: 'asc' } });
    const decisions = await this.prisma.moderationDecision.findMany({ where: { caseId: id }, orderBy: { decidedAt: 'asc' } });
    const comments = await this.prisma.moderationComment.findMany({ where: { caseId: id }, orderBy: { createdAt: 'asc' } });

    return { ...moderationCase, steps, decisions, comments };
  }

  async aiScreen(input: { caseId: string; actorId: string }) {
    const moderationCase = await this.requireCase(input.caseId, ModerationStatus.SELLER_SUBMIT);
    const product = await this.requireProduct(moderationCase.entityId);
    const documents = await this.prisma.productDocument.findMany({ where: { productId: product.id } });
    const images = await this.prisma.productImage.findMany({ where: { productId: product.id } });

    await this.transitionCase(input.caseId, ModerationStatus.SELLER_SUBMIT, ModerationStatus.AI_SCREENING, input.actorId, 'AI_SCREENING_START');
    await this.productsService.updateProductStatusForModeration(
      product.id,
      ProductStatus.AI_REVIEWING,
      input.actorId,
      'AI screening started'
    );
    const result = await this.aiProvider.screen({
      productId: product.id,
      title: product.name,
      description: product.description ?? undefined,
      category: product.category ?? undefined,
      imagesMetadata: images.map((image) => asRecord(image.metadata)),
      documentsMetadata: documents.map((document) => asRecord(document.metadata))
    });
    await this.prisma.moderationStep.updateMany({
      where: { caseId: input.caseId, stepCode: 'AI_SCREENING' },
      data: {
        status: result.approved ? 'APPROVED' : 'NEED_MORE_INFO',
        completedAt: new Date(),
        metadata: {
          approved: result.approved,
          riskScore: result.riskScore,
          checks: result.checks,
          policyFlags: result.policyFlags,
          providerReference: result.providerReference,
          rawResponse: result.rawResponse
        } as any
      }
    });
    await this.prisma.moderationDecision.create({
      data: {
        caseId: input.caseId,
        decision: result.approved ? 'AI_APPROVE' : 'AI_NEED_MORE_INFO',
        reason: result.policyFlags.join(', ') || undefined,
        decidedBy: input.actorId,
        metadata: {
          riskScore: result.riskScore,
          checks: result.checks,
          providerReference: result.providerReference,
          rawResponse: result.rawResponse
        } as any
      }
    });

    if (!result.approved) {
      await this.productsService.updateProductStatusForModeration(
        product.id,
        ProductStatus.NEED_MORE_INFO,
        input.actorId,
        'AI screening requires more information'
      );
      await this.transitionCase(input.caseId, ModerationStatus.AI_SCREENING, ModerationStatus.NEED_MORE_INFO, input.actorId, 'AI_NEED_MORE_INFO');
    } else {
      await this.productsService.updateProductStatusForModeration(
        product.id,
        ProductStatus.MODERATOR_REVIEWING,
        input.actorId,
        'AI screening approved'
      );
      await this.transitionCase(input.caseId, ModerationStatus.AI_SCREENING, ModerationStatus.MODERATOR_REVIEW, input.actorId, 'AI_APPROVE');
    }

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'AI_SCREENING_DECISION',
      entityType: 'moderation_case',
      entityId: input.caseId,
      after: { approved: result.approved, riskScore: result.riskScore, providerReference: result.providerReference }
    });

    return this.getCase(input.caseId);
  }

  async moderatorApprove(input: { caseId: string; actorId: string; reason?: string }) {
    const moderationCase = await this.requireCase(input.caseId, ModerationStatus.MODERATOR_REVIEW);
    await this.productsService.updateProductStatusForModeration(
      moderationCase.entityId,
      ProductStatus.EXPERT_REVIEWING,
      input.actorId,
      input.reason ?? 'Moderator approved'
    );
    await this.completeDecisionStep(input.caseId, 'MODERATOR_REVIEW', 'MODERATOR_APPROVE', input.actorId, input.reason);
    await this.transitionCase(input.caseId, ModerationStatus.MODERATOR_REVIEW, ModerationStatus.EXPERT_REVIEW, input.actorId, 'MODERATOR_APPROVE');

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'MODERATOR_DECISION',
      entityType: 'moderation_case',
      entityId: input.caseId,
      after: { decision: 'APPROVE' },
      reason: input.reason
    });

    return this.getCase(input.caseId);
  }

  async moderatorReject(input: { caseId: string; actorId: string; reason?: string; needMoreInfo?: boolean }) {
    return this.rejectOrNeedInfo({
      ...input,
      expectedStatus: ModerationStatus.MODERATOR_REVIEW,
      stepCode: 'MODERATOR_REVIEW',
      decisionPrefix: 'MODERATOR',
      auditAction: 'MODERATOR_DECISION'
    });
  }

  async expertApprove(input: { caseId: string; actorId: string; reason?: string }) {
    const moderationCase = await this.requireCase(input.caseId, ModerationStatus.EXPERT_REVIEW);
    await this.productsService.updateProductStatusForModeration(
      moderationCase.entityId,
      ProductStatus.APPROVED,
      input.actorId,
      input.reason ?? 'Expert approved'
    );
    await this.completeDecisionStep(input.caseId, 'EXPERT_REVIEW', 'EXPERT_APPROVE', input.actorId, input.reason);
    await this.transitionCase(input.caseId, ModerationStatus.EXPERT_REVIEW, ModerationStatus.APPROVED_FOR_QR, input.actorId, 'EXPERT_APPROVE');
    await this.transitionCase(input.caseId, ModerationStatus.APPROVED_FOR_QR, ModerationStatus.QR_ALLOWED, input.actorId, 'QR_ALLOWED');

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'EXPERT_DECISION',
      entityType: 'moderation_case',
      entityId: input.caseId,
      after: { decision: 'APPROVE', status: ModerationStatus.QR_ALLOWED },
      reason: input.reason
    });

    return this.getCase(input.caseId);
  }

  async expertReject(input: { caseId: string; actorId: string; reason?: string; needMoreInfo?: boolean }) {
    return this.rejectOrNeedInfo({
      ...input,
      expectedStatus: ModerationStatus.EXPERT_REVIEW,
      stepCode: 'EXPERT_REVIEW',
      decisionPrefix: 'EXPERT',
      auditAction: 'EXPERT_DECISION'
    });
  }

  async requestMoreInfo(input: { caseId: string; actorId: string; reason?: string }) {
    const moderationCase = await this.requireAnyOpenCase(input.caseId);
    await this.productsService.updateProductStatusForModeration(
      moderationCase.entityId,
      ProductStatus.NEED_MORE_INFO,
      input.actorId,
      input.reason ?? 'More information requested'
    );
    await this.transitionCase(
      input.caseId,
      moderationCase.status as ModerationStatus,
      ModerationStatus.NEED_MORE_INFO,
      input.actorId,
      'REQUEST_MORE_INFO'
    );
    await this.prisma.moderationDecision.create({
      data: {
        caseId: input.caseId,
        decision: 'REQUEST_MORE_INFO',
        reason: input.reason,
        decidedBy: input.actorId
      }
    });
    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'MODERATION_REQUEST_MORE_INFO',
      entityType: 'moderation_case',
      entityId: input.caseId,
      reason: input.reason
    });

    return this.getCase(input.caseId);
  }

  private async rejectOrNeedInfo(input: {
    caseId: string;
    actorId: string;
    reason?: string;
    needMoreInfo?: boolean;
    expectedStatus: ModerationStatus.MODERATOR_REVIEW | ModerationStatus.EXPERT_REVIEW;
    stepCode: string;
    decisionPrefix: string;
    auditAction: string;
  }) {
    const moderationCase = await this.requireCase(input.caseId, input.expectedStatus);
    const productStatus = input.needMoreInfo ? ProductStatus.NEED_MORE_INFO : ProductStatus.REJECTED;
    const moderationStatus = input.needMoreInfo ? ModerationStatus.NEED_MORE_INFO : ModerationStatus.REJECTED;
    const decision = input.needMoreInfo ? `${input.decisionPrefix}_NEED_MORE_INFO` : `${input.decisionPrefix}_REJECT`;

    await this.productsService.updateProductStatusForModeration(
      moderationCase.entityId,
      productStatus,
      input.actorId,
      input.reason ?? decision
    );
    await this.completeDecisionStep(input.caseId, input.stepCode, decision, input.actorId, input.reason);
    await this.transitionCase(input.caseId, input.expectedStatus, moderationStatus, input.actorId, decision);
    await this.auditLogger.append({
      actorId: input.actorId,
      action: input.auditAction,
      entityType: 'moderation_case',
      entityId: input.caseId,
      after: { decision },
      reason: input.reason
    });

    return this.getCase(input.caseId);
  }

  private async completeDecisionStep(caseId: string, stepCode: string, decision: string, actorId: string, reason?: string) {
    await this.prisma.moderationStep.updateMany({
      where: { caseId, stepCode },
      data: {
        status: decision.endsWith('APPROVE') ? 'APPROVED' : decision.endsWith('REJECT') ? 'REJECTED' : 'NEED_MORE_INFO',
        completedAt: new Date()
      }
    });
    await this.prisma.moderationDecision.create({
      data: {
        caseId,
        decision,
        reason,
        decidedBy: actorId
      }
    });
  }

  private async transitionCase(
    caseId: string,
    fromStatus: ModerationStatus,
    toStatus: ModerationStatus,
    actorId: string,
    decision: string
  ) {
    assertModerationStatusTransition(fromStatus, toStatus);
    const updated = await this.prisma.moderationCase.update({
      where: { id: caseId },
      data: { status: toStatus as any }
    });

    await this.auditLogger.append({
      actorId,
      action: 'MODERATION_STATUS_CHANGED',
      entityType: 'moderation_case',
      entityId: caseId,
      before: { status: fromStatus },
      after: { status: toStatus },
      reason: decision
    });

    return updated;
  }

  private async requireCase(caseId: string, expectedStatus: ModerationStatus) {
    const moderationCase = await this.requireAnyOpenCase(caseId);

    if (moderationCase.status !== expectedStatus) {
      throw new BadRequestException(`Moderation case must be ${expectedStatus}`);
    }

    return moderationCase;
  }

  private async requireAnyOpenCase(caseId: string) {
    const moderationCase = await this.prisma.moderationCase.findUnique({ where: { id: caseId } });

    if (!moderationCase) {
      throw new NotFoundException('Moderation case not found');
    }

    if ([ModerationStatus.REJECTED, ModerationStatus.QR_ALLOWED, ModerationStatus.CLOSED].includes(moderationCase.status as ModerationStatus)) {
      throw new BadRequestException(`Moderation case cannot be changed from ${moderationCase.status}`);
    }

    return moderationCase;
  }

  private async requireProduct(productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
