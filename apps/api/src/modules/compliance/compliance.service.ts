import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { QrStatus } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AUDIT_LOGGER } from '../qr-core/qr-core.tokens';
import { readPagination, toPaginationEnvelope } from '../qr-printing/qr-printing.service';
import { sanitizePrintResponse } from '../qr-printing/print-response.mapper';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger
  ) {}

  async getQrBatchTrace(input: { id: string; actorId: string }) {
    const batch = await this.prisma.qrBatch.findUnique({ where: { id: input.id } });

    if (!batch) {
      throw new NotFoundException('QR batch not found');
    }

    const [product, seller, qrCodes, printJobs, auditLogs] = await Promise.all([
      this.prisma.product.findUnique({ where: { id: batch.productId } }),
      this.prisma.seller.findUnique({ where: { id: batch.sellerId } }),
      this.prisma.qrCode.findMany({
        where: { batchId: input.id },
        orderBy: { createdAt: 'asc' }
      }),
      this.prisma.printJob.findMany({
        where: { qrBatchId: input.id },
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'qr_batch', entityId: input.id },
        orderBy: { createdAt: 'desc' },
        take: 50
      })
    ]);

    await this.writeTraceAudit(input.actorId, 'qr_batch', input.id);
    return sanitizePrintResponse({
      batch: {
        id: batch.id,
        status: batch.status,
        quantity: batch.quantity,
        productId: batch.productId,
        sellerId: batch.sellerId,
        createdAt: batch.createdAt
      },
      productSummary: product ? toProductSummary(product) : undefined,
      sellerSummary: seller ? toSellerSummary(seller) : undefined,
      generatedCount: qrCodes.length,
      activationCount: qrCodes.filter((qrCode) => qrCode.status === QrStatus.ACTIVATED).length,
      qrCodeStatusCounts: countByStatus(qrCodes),
      printJobsSummary: printJobs.map(toPrintJobSummary),
      voidLockRecallInfo: {
        voided: countStatus(qrCodes, QrStatus.VOIDED),
        locked: countStatus(qrCodes, QrStatus.LOCKED),
        recalled: countStatus(qrCodes, QrStatus.RECALLED),
        expired: countStatus(qrCodes, QrStatus.EXPIRED)
      },
      auditTimeline: auditLogs.map(toAuditSummary)
    });
  }

  async getPrintJobAudit(input: { id: string; actorId: string; query: any }) {
    const printJob = await this.prisma.printJob.findUnique({ where: { id: input.id } });

    if (!printJob) {
      throw new NotFoundException('Print job not found');
    }

    const pagination = readPagination(input.query);
    const where = { entityType: 'print_job', entityId: input.id };
    const [template, printer, exportFiles, items, total, logs] = await Promise.all([
      printJob.templateId ? this.prisma.printTemplate.findUnique({ where: { id: printJob.templateId } }) : Promise.resolve(null),
      printJob.printerDeviceId ? this.prisma.printerDevice.findUnique({ where: { id: printJob.printerDeviceId } }) : Promise.resolve(null),
      this.prisma.printExportFile.findMany({ where: { printJobId: input.id }, orderBy: { generatedAt: 'desc' } }),
      this.prisma.printJobItem.findMany({ where: { printJobId: input.id }, orderBy: { createdAt: 'asc' } }),
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit
      })
    ]);

    await this.writeTraceAudit(input.actorId, 'print_job', input.id);
    return sanitizePrintResponse({
      printJob: toPrintJobSummary(printJob),
      template: template
        ? {
            id: template.id,
            code: template.code,
            name: template.name,
            format: template.format,
            status: template.status
          }
        : undefined,
      printer: printer
        ? {
            id: printer.id,
            code: printer.code,
            name: printer.name,
            status: printer.status
          }
        : undefined,
      exportFiles: exportFiles.map((file) => ({
        id: file.id,
        format: file.format,
        checksum: file.checksum,
        fileSize: file.fileSize,
        generatedAt: file.generatedAt,
        generatedBy: file.generatedBy
      })),
      lifecycleTimeline: logs
        .filter((log) => log.action === 'PRINT_JOB_STATUS_CHANGED' || log.action === 'PRINT_JOB_ACTIVATED')
        .map(toAuditSummary),
      actorSummary: uniqueDefined(logs.map((log) => log.actorId)),
      itemCountsByStatus: countByStatus(items),
      auditLogs: toPaginationEnvelope(pagination, total, logs.map(toAuditSummary))
    });
  }

  async getQrCodeTrace(input: { publicCode: string; actorId: string }) {
    const qrCode = await this.prisma.qrCode.findUnique({ where: { publicCode: input.publicCode } });

    if (!qrCode) {
      throw new NotFoundException('QR code not found');
    }

    const [batch, product, seller, statusLogs, printItems, scanLogs, riskEvents, auditLogs] = await Promise.all([
      qrCode.batchId ? this.prisma.qrBatch.findUnique({ where: { id: qrCode.batchId } }) : Promise.resolve(null),
      this.prisma.product.findUnique({ where: { id: qrCode.productId } }),
      this.prisma.seller.findUnique({ where: { id: qrCode.sellerId } }),
      this.prisma.qrStatusLog.findMany({
        where: { qrCodeId: qrCode.id },
        orderBy: { createdAt: 'asc' }
      }),
      this.prisma.printJobItem.findMany({
        where: { qrCodeId: qrCode.id },
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.scanLog.findMany({
        where: { qrCodeId: qrCode.id },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      this.prisma.scanRiskEvent.findMany({
        where: { qrCodeId: qrCode.id },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'qr_code', entityId: qrCode.id },
        orderBy: { createdAt: 'desc' },
        take: 50
      })
    ]);
    const printJob = printItems[0] ? await this.prisma.printJob.findUnique({ where: { id: printItems[0].printJobId } }) : null;

    await this.writeTraceAudit(input.actorId, 'qr_code', qrCode.id);
    return sanitizePrintResponse({
      publicCode: qrCode.publicCode,
      currentStatus: qrCode.status,
      qrBatchId: qrCode.batchId,
      batchStatus: batch?.status,
      productSummary: product ? toProductSummary(product) : undefined,
      sellerSummary: seller ? toSellerSummary(seller) : undefined,
      printJobSummary: printJob ? toPrintJobSummary(printJob) : undefined,
      activationInfo: {
        activatedAt: qrCode.activatedAt,
        activationStatusLog: statusLogs.find((log) => log.toStatus === QrStatus.ACTIVATED)
      },
      scanSummary: {
        totalScans: scanLogs.length,
        lastScannedAt: scanLogs[0]?.createdAt,
        resultCounts: countByResult(scanLogs)
      },
      riskEventsSummary: {
        totalRiskEvents: riskEvents.length,
        byRule: countByField(riskEvents, 'ruleCode'),
        bySeverity: countByField(riskEvents, 'severity')
      },
      auditTimeline: [...statusLogs.map(toQrStatusLogSummary), ...auditLogs.map(toAuditSummary)].sort(compareTimelineDesc)
    });
  }

  async getSellerQrSummary(input: { sellerId: string; actorId: string }) {
    const seller = await this.prisma.seller.findUnique({ where: { id: input.sellerId } });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    const [qrCodes, qrBatchCount, printJobs] = await Promise.all([
      this.prisma.qrCode.findMany({
        where: { sellerId: input.sellerId },
        select: { status: true }
      }),
      this.prisma.qrBatch.count({ where: { sellerId: input.sellerId } }),
      this.prisma.printJob.findMany({
        where: { sellerId: input.sellerId },
        select: { status: true }
      })
    ]);

    await this.writeTraceAudit(input.actorId, 'seller', input.sellerId);
    return sanitizePrintResponse({
      sellerSummary: toSellerSummary(seller),
      totalBatches: qrBatchCount,
      totalQrCodes: qrCodes.length,
      countsByQrStatus: countByStatus(qrCodes),
      printJobCountsByStatus: countByStatus(printJobs),
      activationCount: qrCodes.filter((qrCode) => qrCode.status === QrStatus.ACTIVATED).length
    });
  }

  async getProductQrSummary(input: { productId: string; actorId: string }) {
    const product = await this.prisma.product.findUnique({ where: { id: input.productId } });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const [qrCodes, qrBatchCount, printJobs] = await Promise.all([
      this.prisma.qrCode.findMany({
        where: { productId: input.productId },
        select: { status: true }
      }),
      this.prisma.qrBatch.count({ where: { productId: input.productId } }),
      this.prisma.printJob.findMany({
        where: { productId: input.productId },
        select: { status: true }
      })
    ]);

    await this.writeTraceAudit(input.actorId, 'product', input.productId);
    return sanitizePrintResponse({
      productSummary: toProductSummary(product),
      totalBatches: qrBatchCount,
      totalQrCodes: qrCodes.length,
      countsByQrStatus: countByStatus(qrCodes),
      printJobCountsByStatus: countByStatus(printJobs),
      activationCount: qrCodes.filter((qrCode) => qrCode.status === QrStatus.ACTIVATED).length
    });
  }

  private async writeTraceAudit(actorId: string, entityType: string, entityId: string) {
    await this.auditLogger.append({
      actorId,
      action: 'COMPLIANCE_TRACE_VIEWED',
      entityType,
      entityId
    });
  }
}

function toProductSummary(product: {
  id: string;
  code: string;
  name: string;
  brand: string | null;
  category: string | null;
  publicRef: string | null;
  status: string;
}) {
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    brand: product.brand,
    category: product.category,
    publicRef: product.publicRef,
    status: product.status
  };
}

function toSellerSummary(seller: { id: string; code: string; displayName: string; status: string }) {
  return {
    id: seller.id,
    code: seller.code,
    displayName: seller.displayName,
    status: seller.status
  };
}

function toPrintJobSummary(printJob: {
  id: string;
  jobCode: string;
  qrBatchId: string;
  productId: string;
  sellerId: string;
  templateId: string | null;
  printerDeviceId: string | null;
  status: string;
  quantity: number;
  requestedBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  exportedAt: Date | null;
  printedAt: Date | null;
  activatedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: printJob.id,
    jobCode: printJob.jobCode,
    qrBatchId: printJob.qrBatchId,
    productId: printJob.productId,
    sellerId: printJob.sellerId,
    templateId: printJob.templateId,
    printerDeviceId: printJob.printerDeviceId,
    status: printJob.status,
    quantity: printJob.quantity,
    requestedBy: printJob.requestedBy,
    approvedBy: printJob.approvedBy,
    approvedAt: printJob.approvedAt,
    exportedAt: printJob.exportedAt,
    printedAt: printJob.printedAt,
    activatedAt: printJob.activatedAt,
    cancelledAt: printJob.cancelledAt,
    createdAt: printJob.createdAt,
    updatedAt: printJob.updatedAt
  };
}

function toAuditSummary(log: {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  createdAt: Date;
}) {
  return {
    id: log.id,
    actorId: log.actorId,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    before: log.before,
    after: log.after,
    reason: log.reason,
    createdAt: log.createdAt
  };
}

function toQrStatusLogSummary(log: {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  actorId: string | null;
  createdAt: Date;
}) {
  return {
    id: log.id,
    action: 'QR_STATUS_LOG',
    fromStatus: log.fromStatus,
    toStatus: log.toStatus,
    reason: log.reason,
    actorId: log.actorId,
    createdAt: log.createdAt
  };
}

function countByStatus(rows: Array<{ status: string }>): Record<string, number> {
  return countByField(rows, 'status');
}

function countStatus(rows: Array<{ status: string }>, status: string): number {
  return rows.filter((row) => row.status === status).length;
}

function countByResult(rows: Array<{ result: string }>): Record<string, number> {
  return countByField(rows, 'result');
}

function countByField<T extends Record<string, unknown>>(rows: T[], field: keyof T): Record<string, number> {
  return rows.reduce<Record<string, number>>((accumulator, row) => {
    const value = String(row[field] ?? 'UNKNOWN');
    accumulator[value] = (accumulator[value] ?? 0) + 1;
    return accumulator;
  }, {});
}

function uniqueDefined(values: Array<string | null>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

function compareTimelineDesc(left: { createdAt: Date }, right: { createdAt: Date }): number {
  return right.createdAt.getTime() - left.createdAt.getTime();
}
