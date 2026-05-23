import { randomUUID } from 'crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { PrintBatchStatus, PrinterDeviceStatus, PrintExportFormat, PrintJobStatus, QrStatus } from '@ivs/shared-types';
import type { PrintJob } from '@prisma/client';
import { assertQrStatusTransition, canTransitionQrStatus } from '@ivs/qr-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AUDIT_LOGGER } from '../qr-core/qr-core.tokens';
import type { PrintExportGenerator } from './print-export.generator';
import { assertPrintJobStatusTransition } from './print-job-lifecycle';
import { sanitizePrintResponse, toSafePrintExportFileResponse, toSafePrintJobResponse } from './print-response.mapper';

export const PRINT_EXPORT_GENERATOR = Symbol('PRINT_EXPORT_GENERATOR');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const INVALID_BATCH_STATUSES = new Set<string>([PrintBatchStatus.FAILED, PrintBatchStatus.VOIDED, 'LOCKED', 'RECALLED', 'EXPIRED']);
const INVALID_QR_STATUSES = new Set<QrStatus>([
  QrStatus.INVALID,
  QrStatus.VOIDED,
  QrStatus.EXPIRED,
  QrStatus.LOCKED,
  QrStatus.RECALLED
]);

@Injectable()
export class QrPrintingService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
    @Inject(PRINT_EXPORT_GENERATOR) private readonly exportGenerator: PrintExportGenerator
  ) {}

  async createPrintTemplate(input: { actorId: string; body: any }) {
    const body = input.body ?? {};
    requireString(body.code, 'Template code is required');
    requireString(body.name, 'Template name is required');
    requirePositiveNumber(body.widthMm, 'Template widthMm must be greater than 0');
    requirePositiveNumber(body.heightMm, 'Template heightMm must be greater than 0');
    requirePositiveInteger(body.dpi, 'Template dpi must be a positive integer');

    const template = await this.prisma.printTemplate.create({
      data: {
        code: body.code,
        name: body.name,
        description: body.description,
        widthMm: body.widthMm,
        heightMm: body.heightMm,
        dpi: body.dpi,
        format: readPrintExportFormat(body.format),
        layoutJson: (body.layoutJson ?? {}) as any,
        status: body.status ?? 'ACTIVE'
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_TEMPLATE_CREATED',
      entityType: 'print_template',
      entityId: template.id,
      after: { code: template.code, status: template.status }
    });

    return toSafePrintTemplateResponse(template);
  }

  async listPrintTemplates(query: any) {
    const pagination = readPagination(query);
    const [total, templates] = await Promise.all([
      this.prisma.printTemplate.count(),
      this.prisma.printTemplate.findMany({
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit
      })
    ]);

    return toPaginationEnvelope(pagination, total, templates.map(toSafePrintTemplateResponse));
  }

  async getPrintTemplate(id: string) {
    return toSafePrintTemplateResponse(await this.requirePrintTemplate(id));
  }

  async updatePrintTemplate(input: { id: string; actorId: string; body: any }) {
    const existing = await this.requirePrintTemplate(input.id);
    const body = input.body ?? {};

    const updated = await this.prisma.printTemplate.update({
      where: { id: input.id },
      data: {
        code: typeof body.code === 'string' ? body.code : undefined,
        name: typeof body.name === 'string' ? body.name : undefined,
        description: body.description === undefined ? undefined : body.description,
        widthMm: body.widthMm === undefined ? undefined : body.widthMm,
        heightMm: body.heightMm === undefined ? undefined : body.heightMm,
        dpi: body.dpi === undefined ? undefined : body.dpi,
        format: body.format === undefined ? undefined : readPrintExportFormat(body.format),
        layoutJson: body.layoutJson === undefined ? undefined : (body.layoutJson as any),
        status: typeof body.status === 'string' ? body.status : undefined
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_TEMPLATE_UPDATED',
      entityType: 'print_template',
      entityId: input.id,
      before: { code: existing.code, status: existing.status },
      after: { code: updated.code, status: updated.status }
    });

    return toSafePrintTemplateResponse(updated);
  }

  async archivePrintTemplate(input: { id: string; actorId: string }) {
    const existing = await this.requirePrintTemplate(input.id);
    const updated = await this.prisma.printTemplate.update({
      where: { id: input.id },
      data: { status: 'ARCHIVED' }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_TEMPLATE_ARCHIVED',
      entityType: 'print_template',
      entityId: input.id,
      before: { status: existing.status },
      after: { status: updated.status }
    });

    return toSafePrintTemplateResponse(updated);
  }

  async createPrinterDevice(input: { actorId: string; body: any }) {
    const body = input.body ?? {};
    requireString(body.code, 'Printer device code is required');
    requireString(body.name, 'Printer device name is required');

    const device = await this.prisma.printerDevice.create({
      data: {
        code: body.code,
        name: body.name,
        provider: body.provider,
        model: body.model,
        status: readPrinterDeviceStatus(body.status),
        location: body.location,
        metadataJson: body.metadataJson ?? body.metadata
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINTER_DEVICE_CREATED',
      entityType: 'printer_device',
      entityId: device.id,
      after: { code: device.code, status: device.status }
    });

    return toSafePrinterDeviceResponse(device);
  }

  async listPrinterDevices(query: any) {
    const pagination = readPagination(query);
    const [total, devices] = await Promise.all([
      this.prisma.printerDevice.count(),
      this.prisma.printerDevice.findMany({
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit
      })
    ]);

    return toPaginationEnvelope(pagination, total, devices.map(toSafePrinterDeviceResponse));
  }

  async getPrinterDevice(id: string) {
    return toSafePrinterDeviceResponse(await this.requirePrinterDevice(id));
  }

  async updatePrinterDevice(input: { id: string; actorId: string; body: any }) {
    const existing = await this.requirePrinterDevice(input.id);
    const body = input.body ?? {};
    const updated = await this.prisma.printerDevice.update({
      where: { id: input.id },
      data: {
        code: typeof body.code === 'string' ? body.code : undefined,
        name: typeof body.name === 'string' ? body.name : undefined,
        provider: body.provider === undefined ? undefined : body.provider,
        model: body.model === undefined ? undefined : body.model,
        status: body.status === undefined ? undefined : readPrinterDeviceStatus(body.status),
        location: body.location === undefined ? undefined : body.location,
        metadataJson: body.metadataJson === undefined && body.metadata === undefined ? undefined : (body.metadataJson ?? body.metadata)
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINTER_DEVICE_UPDATED',
      entityType: 'printer_device',
      entityId: input.id,
      before: { code: existing.code, status: existing.status },
      after: { code: updated.code, status: updated.status }
    });

    return toSafePrinterDeviceResponse(updated);
  }

  async revokePrinterDevice(input: { id: string; actorId: string }) {
    const existing = await this.requirePrinterDevice(input.id);
    const updated = await this.prisma.printerDevice.update({
      where: { id: input.id },
      data: { status: PrinterDeviceStatus.REVOKED as any }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINTER_DEVICE_REVOKED',
      entityType: 'printer_device',
      entityId: input.id,
      before: { status: existing.status },
      after: { status: updated.status }
    });

    return toSafePrinterDeviceResponse(updated);
  }

  async createPrintJob(input: { actorId: string; body: any }) {
    const body = input.body ?? {};
    requireString(body.qrBatchId, 'QR batch id is required');
    requireString(body.templateId, 'Print template id is required');

    const [batch, template, device] = await Promise.all([
      this.prisma.qrBatch.findUnique({ where: { id: body.qrBatchId } }),
      this.prisma.printTemplate.findUnique({ where: { id: body.templateId } }),
      body.printerDeviceId ? this.prisma.printerDevice.findUnique({ where: { id: body.printerDeviceId } }) : Promise.resolve(null)
    ]);

    if (!batch) {
      throw new NotFoundException('QR batch not found');
    }

    if (!template || ['ARCHIVED', 'INACTIVE'].includes(template.status)) {
      throw new BadRequestException('Active print template is required');
    }

    if (body.printerDeviceId && (!device || device.status !== PrinterDeviceStatus.ACTIVE)) {
      throw new BadRequestException('Printer device must be ACTIVE');
    }

    if (INVALID_BATCH_STATUSES.has(batch.status)) {
      throw new BadRequestException(`QR batch cannot be printed from ${batch.status}`);
    }

    const request = await this.prisma.qrBatchRequest.findFirst({
      where: { qrBatchId: batch.id },
      orderBy: { createdAt: 'desc' }
    });

    if (request && request.status !== 'QR_BATCH_CREATED') {
      throw new BadRequestException('QR batch request is not approved/generated');
    }

    const qrCodes = await this.prisma.qrCode.findMany({
      where: { batchId: batch.id },
      orderBy: { createdAt: 'asc' }
    });

    if (qrCodes.length === 0) {
      throw new BadRequestException('QR batch has no QR codes');
    }

    const invalidQr = qrCodes.find((qrCode) => INVALID_QR_STATUSES.has(qrCode.status as QrStatus));

    if (invalidQr) {
      throw new BadRequestException(`QR batch contains invalid QR status ${invalidQr.status}`);
    }

    const eligibleQrCodes = qrCodes.filter((qrCode) => qrCode.status === QrStatus.CREATED);

    if (eligibleQrCodes.length === 0) {
      throw new BadRequestException('QR batch has no eligible QR codes');
    }

    if (eligibleQrCodes.length !== qrCodes.length) {
      throw new BadRequestException('QR batch quantity does not match eligible QR code count');
    }

    if (body.quantity !== undefined && Number(body.quantity) !== eligibleQrCodes.length) {
      throw new BadRequestException('Requested quantity does not match eligible QR code count');
    }

    const jobCode = typeof body.jobCode === 'string' ? body.jobCode : `PJ-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const printJob = await this.prisma.$transaction(async (tx) => {
      const created = await tx.printJob.create({
        data: {
          jobCode,
          qrBatchId: batch.id,
          productId: batch.productId,
          sellerId: batch.sellerId,
          templateId: template.id,
          printerDeviceId: device?.id,
          status: PrintJobStatus.DRAFT as any,
          quantity: eligibleQrCodes.length,
          requestedBy: input.actorId,
          metadataJson: body.metadataJson ?? body.metadata
        }
      });

      await tx.printJobItem.createMany({
        data: eligibleQrCodes.map((qrCode) => ({
          printJobId: created.id,
          qrCodeId: qrCode.id,
          publicCode: qrCode.publicCode,
          serialNo: qrCode.serialNo,
          status: 'PENDING'
        }))
      });

      return created;
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_JOB_CREATED',
      entityType: 'print_job',
      entityId: printJob.id,
      after: { jobCode: printJob.jobCode, status: printJob.status, quantity: printJob.quantity, qrBatchId: batch.id }
    });

    return this.getPrintJob(printJob.id);
  }

  async listPrintJobs(query: any) {
    const pagination = readPagination(query);
    const [total, jobs] = await Promise.all([
      this.prisma.printJob.count(),
      this.prisma.printJob.findMany({
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit
      })
    ]);

    return toPaginationEnvelope(pagination, total, jobs.map((job) => toSafePrintJobResponse(job as unknown as Record<string, unknown>)));
  }

  async getPrintJob(id: string) {
    const printJob = await this.requirePrintJob(id);
    const [items, exportFiles] = await Promise.all([
      this.prisma.printJobItem.findMany({ where: { printJobId: id }, orderBy: { createdAt: 'asc' } }),
      this.prisma.printExportFile.findMany({ where: { printJobId: id }, orderBy: { createdAt: 'desc' } })
    ]);

    return sanitizePrintResponse({
      ...toSafePrintJobResponse(printJob as unknown as Record<string, unknown>),
      items: items.map(toSafePrintJobItemResponse),
      exportFiles: exportFiles.map((file) => toSafePrintExportFileResponse(file as unknown as Record<string, unknown>))
    });
  }

  async submitPrintJob(id: string, actorId: string) {
    await this.transitionPrintJob(id, PrintJobStatus.SUBMITTED, actorId);
    return this.getPrintJob(id);
  }

  async approvePrintJob(id: string, actorId: string) {
    await this.transitionPrintJob(id, PrintJobStatus.APPROVED, actorId, {
      approvedBy: actorId,
      approvedAt: new Date()
    });
    return this.getPrintJob(id);
  }

  async exportPrintJob(input: { id: string; actorId: string; format?: PrintExportFormat | string }) {
    const exporting = await this.transitionPrintJob(input.id, PrintJobStatus.EXPORTING, input.actorId);
    const items = await this.prisma.printJobItem.findMany({ where: { printJobId: input.id }, orderBy: { createdAt: 'asc' } });
    const format = readPrintExportFormat(input.format ?? PrintExportFormat.PDF_MANIFEST);
    const generated = await this.exportGenerator.generate({
      printJobId: exporting.id,
      jobCode: exporting.jobCode,
      format,
      generatedBy: input.actorId,
      itemCount: items.length
    });

    const [exportFile] = await this.prisma.$transaction(async (tx) => {
      await this.transitionLinkedQrCodes(tx, items, QrStatus.PENDING_PRINT, input.actorId, 'QR code queued for printing export');
      await tx.qrBatch.update({
        where: { id: exporting.qrBatchId },
        data: { status: PrintBatchStatus.PENDING_PRINT as any }
      });

      const createdExportFile = await tx.printExportFile.create({
        data: {
          printJobId: input.id,
          format: generated.format as any,
          storageKey: generated.storageKey,
          checksum: generated.checksum,
          fileSize: generated.fileSize,
          generatedAt: generated.generatedAt,
          generatedBy: generated.generatedBy,
          metadataJson: generated.metadataJson as any
        }
      });

      return [createdExportFile];
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_EXPORT_FILE_CREATED',
      entityType: 'print_export_file',
      entityId: exportFile.id,
      after: { printJobId: input.id, format: exportFile.format, storageKey: exportFile.storageKey }
    });
    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'PRINT_JOB_EXPORTED',
      entityType: 'print_job',
      entityId: input.id,
      after: { exportFileId: exportFile.id, format: exportFile.format }
    });

    await this.transitionPrintJob(input.id, PrintJobStatus.EXPORTED, input.actorId, {
      exportedAt: generated.generatedAt
    });
    return this.getPrintJob(input.id);
  }

  async markPrintJobPrinting(id: string, actorId: string) {
    const updated = await this.transitionPrintJob(id, PrintJobStatus.PRINTING, actorId);
    await this.prisma.qrBatch.update({ where: { id: updated.qrBatchId }, data: { status: PrintBatchStatus.PRINTING as any } });
    return this.getPrintJob(id);
  }

  async markPrintJobPrinted(id: string, actorId: string) {
    const job = await this.requirePrintJob(id);
    assertAllowedPrintJobTransition(job.status as PrintJobStatus, PrintJobStatus.PRINTED);
    const items = await this.prisma.printJobItem.findMany({ where: { printJobId: id }, orderBy: { createdAt: 'asc' } });
    const printedAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.transitionLinkedQrCodes(tx, items, QrStatus.PRINTED, actorId, 'QR code printed');
      await tx.printJobItem.updateMany({
        where: { printJobId: id },
        data: { status: 'PRINTED', printedAt }
      });
      await tx.qrBatch.update({ where: { id: job.qrBatchId }, data: { status: PrintBatchStatus.PRINTED as any } });
      return tx.printJob.update({
        where: { id },
        data: { status: PrintJobStatus.PRINTED as any, printedAt }
      });
    });

    await this.writeStatusAudit(job, updated, actorId);
    return this.getPrintJob(id);
  }

  async activatePrintJob(id: string, actorId: string) {
    const job = await this.requirePrintJob(id);
    const items = await this.prisma.printJobItem.findMany({ where: { printJobId: id }, orderBy: { createdAt: 'asc' } });

    if (items.length === 0) {
      throw new BadRequestException('Print job has no items to activate');
    }

    if (job.status === PrintJobStatus.ACTIVATED) {
      if (!job.activatedAt) {
        throw new BadRequestException('Print job activation is inconsistent');
      }

      await this.assertAlreadyActivatedItems(items);
      return this.getPrintJob(id);
    }

    if (job.status !== PrintJobStatus.PRINTED) {
      throw new BadRequestException(`Print job cannot be activated from ${job.status}`);
    }

    assertAllowedPrintJobTransition(PrintJobStatus.PRINTED, PrintJobStatus.ACTIVATION_PENDING);
    assertAllowedPrintJobTransition(PrintJobStatus.ACTIVATION_PENDING, PrintJobStatus.ACTIVATED);

    const activatedAt = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.assertActivatableItems(tx, id, items);

      const activationPending = await tx.printJob.update({
        where: { id },
        data: { status: PrintJobStatus.ACTIVATION_PENDING as any }
      });
      await appendAuditLog(tx, {
        actorId,
        action: 'PRINT_JOB_STATUS_CHANGED',
        entityType: 'print_job',
        entityId: id,
        before: { status: PrintJobStatus.PRINTED },
        after: { status: PrintJobStatus.ACTIVATION_PENDING },
        reason: `${PrintJobStatus.PRINTED} -> ${PrintJobStatus.ACTIVATION_PENDING}`
      });

      await this.transitionLinkedQrCodes(tx, items, QrStatus.ACTIVATED, actorId, 'Print job activated');
      await tx.printJobItem.updateMany({
        where: { printJobId: id },
        data: { status: 'ACTIVATED' }
      });
      await appendAuditLog(tx, {
        actorId,
        action: 'QR_STATUS_CHANGED',
        entityType: 'print_job',
        entityId: id,
        before: { status: QrStatus.PRINTED },
        after: { status: QrStatus.ACTIVATED, qrCodeCount: items.length },
        reason: 'Print job activated linked QR codes'
      });

      const activated = await tx.printJob.update({
        where: { id },
        data: { status: PrintJobStatus.ACTIVATED as any, activatedAt }
      });
      await appendAuditLog(tx, {
        actorId,
        action: 'PRINT_JOB_STATUS_CHANGED',
        entityType: 'print_job',
        entityId: id,
        before: { status: activationPending.status },
        after: { status: PrintJobStatus.ACTIVATED },
        reason: `${PrintJobStatus.ACTIVATION_PENDING} -> ${PrintJobStatus.ACTIVATED}`
      });
      await appendAuditLog(tx, {
        actorId,
        action: 'PRINT_JOB_ACTIVATED',
        entityType: 'print_job',
        entityId: id,
        after: { status: PrintJobStatus.ACTIVATED, activatedAt: activatedAt.toISOString(), qrCodeCount: items.length }
      });

      return activated;
    });

    return {
      ...(await this.getPrintJob(updated.id)),
      activatedQrCodeCount: items.length
    };
  }

  async failPrintJob(input: { id: string; actorId: string; reason?: string }) {
    const updated = await this.transitionPrintJob(input.id, PrintJobStatus.FAILED, input.actorId, {
      failureReason: input.reason ?? 'Print job failed'
    });
    await this.prisma.qrBatch.update({ where: { id: updated.qrBatchId }, data: { status: PrintBatchStatus.FAILED as any } });
    return this.getPrintJob(input.id);
  }

  async cancelPrintJob(input: { id: string; actorId: string }) {
    await this.transitionPrintJob(input.id, PrintJobStatus.CANCELLED, input.actorId, {
      cancelledAt: new Date()
    });
    return this.getPrintJob(input.id);
  }

  async voidPrintJob(input: { id: string; actorId: string }) {
    const job = await this.requirePrintJob(input.id);
    assertAllowedPrintJobTransition(job.status as PrintJobStatus, PrintJobStatus.VOIDED);
    const items = await this.prisma.printJobItem.findMany({ where: { printJobId: input.id }, orderBy: { createdAt: 'asc' } });

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.transitionLinkedQrCodes(tx, items, QrStatus.VOIDED, input.actorId, 'Print job voided');
      await tx.printJobItem.updateMany({
        where: { printJobId: input.id },
        data: { status: 'VOIDED' }
      });
      await tx.qrBatch.update({ where: { id: job.qrBatchId }, data: { status: PrintBatchStatus.VOIDED as any } });
      return tx.printJob.update({
        where: { id: input.id },
        data: { status: PrintJobStatus.VOIDED as any }
      });
    });

    await this.writeStatusAudit(job, updated, input.actorId);
    return this.getPrintJob(input.id);
  }

  private async transitionPrintJob(id: string, toStatus: PrintJobStatus, actorId: string, data: Record<string, unknown> = {}) {
    const existing = await this.requirePrintJob(id);
    assertAllowedPrintJobTransition(existing.status as PrintJobStatus, toStatus);

    const updated = await this.prisma.printJob.update({
      where: { id },
      data: {
        ...data,
        status: toStatus as any
      } as any
    });

    await this.writeStatusAudit(existing, updated, actorId);
    return updated;
  }

  private async transitionLinkedQrCodes(
    tx: any,
    items: Array<{ qrCodeId: string }>,
    toStatus: QrStatus,
    actorId: string,
    reason: string
  ) {
    for (const item of items) {
      const qrCode = await tx.qrCode.findUnique({ where: { id: item.qrCodeId } });

      if (!qrCode) {
        throw new NotFoundException(`QR code not found: ${item.qrCodeId}`);
      }

      if (qrCode.status === toStatus) {
        continue;
      }

      if (!canTransitionQrStatus(qrCode.status as QrStatus, toStatus)) {
        throw new BadRequestException(`QR code cannot transition from ${qrCode.status} to ${toStatus}`);
      }

      assertQrStatusTransition(qrCode.status as QrStatus, toStatus);
      await tx.qrCode.update({
        where: { id: qrCode.id },
        data: {
          status: toStatus as any,
          activatedAt: toStatus === QrStatus.ACTIVATED ? new Date() : qrCode.activatedAt
        }
      });
      await tx.qrStatusLog.create({
        data: {
          qrCodeId: qrCode.id,
          fromStatus: qrCode.status as any,
          toStatus: toStatus as any,
          reason,
          actorId
        }
      });
    }
  }

  private async assertActivatableItems(tx: any, printJobId: string, items: Array<{ printJobId?: string; qrCodeId: string }>) {
    for (const item of items) {
      if (item.printJobId && item.printJobId !== printJobId) {
        throw new BadRequestException('Print job item does not belong to this print job');
      }

      const qrCode = await tx.qrCode.findUnique({ where: { id: item.qrCodeId } });

      if (!qrCode) {
        throw new NotFoundException(`QR code not found: ${item.qrCodeId}`);
      }

      if (INVALID_QR_STATUSES.has(qrCode.status as QrStatus)) {
        throw new BadRequestException(`QR code cannot be activated from ${qrCode.status}`);
      }

      if (qrCode.status !== QrStatus.PRINTED) {
        throw new BadRequestException(`QR code must be PRINTED before activation; current status is ${qrCode.status}`);
      }
    }
  }

  private async assertAlreadyActivatedItems(items: Array<{ qrCodeId: string }>) {
    for (const item of items) {
      const qrCode = await this.prisma.qrCode.findUnique({ where: { id: item.qrCodeId } });

      if (!qrCode || qrCode.status !== QrStatus.ACTIVATED || !qrCode.activatedAt) {
        throw new BadRequestException('Print job activation is inconsistent');
      }
    }
  }

  private async writeStatusAudit(before: PrintJob, after: PrintJob, actorId: string) {
    await this.auditLogger.append({
      actorId,
      action: 'PRINT_JOB_STATUS_CHANGED',
      entityType: 'print_job',
      entityId: after.id,
      before: { status: before.status },
      after: { status: after.status },
      reason: `${before.status} -> ${after.status}`
    });
  }

  private async requirePrintTemplate(id: string) {
    const template = await this.prisma.printTemplate.findUnique({ where: { id } });

    if (!template) {
      throw new NotFoundException('Print template not found');
    }

    return template;
  }

  private async requirePrinterDevice(id: string) {
    const device = await this.prisma.printerDevice.findUnique({ where: { id } });

    if (!device) {
      throw new NotFoundException('Printer device not found');
    }

    return device;
  }

  private async requirePrintJob(id: string) {
    const printJob = await this.prisma.printJob.findUnique({ where: { id } });

    if (!printJob) {
      throw new NotFoundException('Print job not found');
    }

    return printJob;
  }
}

export function readPagination(query: any): { page: number; limit: number; skip: number } {
  const page = readBoundedInteger(query?.page, DEFAULT_PAGE, 1, Number.MAX_SAFE_INTEGER);
  const limit = readBoundedInteger(query?.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  return { page, limit, skip: (page - 1) * limit };
}

export function toPaginationEnvelope<T>(
  pagination: { page: number; limit: number },
  total: number,
  items: T[]
): { page: number; limit: number; total: number; items: T[] } {
  return {
    page: pagination.page,
    limit: pagination.limit,
    total,
    items: sanitizePrintResponse(items)
  };
}

function toSafePrintTemplateResponse(template: Record<string, unknown>): Record<string, unknown> {
  return sanitizePrintResponse({
    id: template.id,
    code: template.code,
    name: template.name,
    description: template.description,
    widthMm: toStringValue(template.widthMm),
    heightMm: toStringValue(template.heightMm),
    dpi: template.dpi,
    format: template.format,
    layoutJson: template.layoutJson,
    status: template.status,
    createdAt: toIsoString(template.createdAt),
    updatedAt: toIsoString(template.updatedAt)
  });
}

function toSafePrinterDeviceResponse(device: Record<string, unknown>): Record<string, unknown> {
  return sanitizePrintResponse({
    id: device.id,
    code: device.code,
    name: device.name,
    provider: device.provider,
    model: device.model,
    status: device.status,
    location: device.location,
    metadataJson: device.metadataJson,
    createdAt: toIsoString(device.createdAt),
    updatedAt: toIsoString(device.updatedAt)
  });
}

function toSafePrintJobItemResponse(item: Record<string, unknown>): Record<string, unknown> {
  return sanitizePrintResponse({
    id: item.id,
    printJobId: item.printJobId,
    qrCodeId: item.qrCodeId,
    publicCode: item.publicCode,
    serialNo: item.serialNo,
    status: item.status,
    printedAt: toIsoString(item.printedAt),
    createdAt: toIsoString(item.createdAt)
  });
}

function readPrintExportFormat(value: unknown): PrintExportFormat {
  if (!value) {
    return PrintExportFormat.PDF_MANIFEST;
  }

  if (!Object.values(PrintExportFormat).includes(value as PrintExportFormat)) {
    throw new BadRequestException('Invalid print export format');
  }

  return value as PrintExportFormat;
}

function readPrinterDeviceStatus(value: unknown): PrinterDeviceStatus {
  if (!value) {
    return PrinterDeviceStatus.ACTIVE;
  }

  if (!Object.values(PrinterDeviceStatus).includes(value as PrinterDeviceStatus)) {
    throw new BadRequestException('Invalid printer device status');
  }

  return value as PrinterDeviceStatus;
}

function readBoundedInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value ?? fallback);

  if (!Number.isInteger(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

function requireString(value: unknown, message: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(message);
  }
}

function requirePositiveNumber(value: unknown, message: string): void {
  if (typeof value !== 'number' || value <= 0) {
    throw new BadRequestException(message);
  }
}

function requirePositiveInteger(value: unknown, message: string): void {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new BadRequestException(message);
  }
}

function toIsoString(value: unknown): string | undefined {
  return value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : undefined;
}

function toStringValue(value: unknown): string | undefined {
  return value === null || value === undefined ? undefined : String(value);
}

function assertAllowedPrintJobTransition(from: PrintJobStatus, to: PrintJobStatus): void {
  try {
    assertPrintJobStatusTransition(from, to);
  } catch (error) {
    throw new BadRequestException(error instanceof Error ? error.message : 'Invalid print job status transition');
  }
}

async function appendAuditLog(
  tx: any,
  input: {
    actorId?: string;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      before: input.before as any,
      after: input.after as any,
      reason: input.reason,
      metadata: input.metadata as any
    }
  });
}
