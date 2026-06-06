import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrintJobStatus } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QrPrintingService } from '../qr-printing/qr-printing.service';
import { buildHtmlLabels, buildQrSvgMap, verifyUrlFor } from './seller-qr.controller';

@Injectable()
export class SellerQrPrintService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly qrPrintingService: QrPrintingService,
  ) {}

  async listLayouts(sellerId: string) {
    return this.prisma.sellerPrintLayout.findMany({
      where: { sellerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLayout(sellerId: string, data: { name: string; layoutJson: any }) {
    if (!data.name) throw new BadRequestException('Name is required');
    if (!data.layoutJson) throw new BadRequestException('Layout JSON is required');

    return this.prisma.sellerPrintLayout.create({
      data: {
        sellerId,
        name: data.name,
        layoutJson: data.layoutJson,
      },
    });
  }

  async listPrintJobs(sellerId: string) {
    return this.prisma.printJob.findMany({
      where: { sellerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPrintJob(sellerId: string, jobId: string) {
    const job = await this.prisma.printJob.findUnique({
      where: { id: jobId },
    });

    if (!job) throw new NotFoundException('Print job not found');
    if (job.sellerId !== sellerId) throw new ForbiddenException('You do not own this print job');

    return job;
  }

  async createPrintJob(sellerId: string, batchId: string, data: { layoutId: string }) {
    const batch = await this.prisma.qrBatch.findUnique({
      where: { id: batchId },
    });

    if (!batch) throw new NotFoundException('Batch not found');
    if (batch.sellerId !== sellerId) throw new ForbiddenException('You do not own this batch');

    const layout = await this.prisma.sellerPrintLayout.findUnique({
      where: { id: data.layoutId },
    });

    if (!layout) throw new NotFoundException('Layout not found');
    if (layout.sellerId !== sellerId) throw new ForbiddenException('You do not own this layout');

    const jobCode = `PJ-${batchId.slice(0, 8)}-${Date.now()}`;

    const job = await this.prisma.printJob.create({
      data: {
        jobCode,
        qrBatchId: batchId,
        productId: batch.productId,
        sellerId,
        layoutId: layout.id,
        layoutSnapshot: layout.layoutJson as any,
        status: PrintJobStatus.PRINTED, // "READY" doesn't exist, using PRINTED as end state for now
        quantity: batch.quantity,
        requestedBy: 'seller',
      },
    });

    return job;
  }

  async downloadPrintJob(sellerId: string, jobId: string) {
    const job = await this.getPrintJob(sellerId, jobId);

    const updatedJob = await this.prisma.printJob.update({
      where: { id: jobId },
      data: {
        downloadCount: { increment: 1 },
        downloadedAt: new Date(),
      },
    });

    // Reuse existing HTML generation logic from SellerQrController
    const qrCodes = await this.prisma.qrCode.findMany({
      where: { batchId: job.qrBatchId },
      select: { publicCode: true, status: true, serialNo: true },
    });

    const qrSvgByCode = await buildQrSvgMap(qrCodes as any);
    const html = buildHtmlLabels(job.qrBatchId, qrCodes as any, qrSvgByCode);

    return {
      fileName: `print-job-${job.jobCode}.html`,
      contentType: 'text/html; charset=utf-8',
      content: html,
    };
  }

  async getBatchCodes(sellerId: string, batchId: string) {
    const batch = await this.prisma.qrBatch.findUnique({
      where: { id: batchId },
    });

    if (!batch) throw new NotFoundException('Batch not found');
    if (batch.sellerId !== sellerId) throw new ForbiddenException('You do not own this batch');

    const codes = await this.prisma.qrCode.findMany({
      where: { batchId },
      select: {
        id: true,
        publicCode: true,
        serialNo: true,
        status: true,
        createdAt: true,
        activatedAt: true,
      },
      orderBy: { serialNo: 'asc' },
    });

    return codes.map(c => ({
      ...c,
      verifyUrl: verifyUrlFor(c.publicCode),
    }));
  }
}
