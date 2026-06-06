import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrintJobStatus } from '@ivs/shared-types';
import { SellerQrPrintService } from './seller-qr-print.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QrPrintingService } from '../qr-printing/qr-printing.service';

describe('SellerQrPrintService', () => {
  let service: SellerQrPrintService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      sellerPrintLayout: {
        findMany: jest.fn(),
        create: jest.fn(),
        findUnique: jest.fn(),
      },
      printJob: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      qrBatch: {
        findUnique: jest.fn(),
      },
      qrCode: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SellerQrPrintService,
        { provide: PrismaService, useValue: prisma },
        { provide: QrPrintingService, useValue: {} },
      ],
    }).compile();

    service = module.get<SellerQrPrintService>(SellerQrPrintService);
  });

  describe('createPrintJob', () => {
    it('should throw NotFoundException if batch not found', async () => {
      prisma.qrBatch.findUnique.mockResolvedValue(null);
      await expect(service.createPrintJob('seller-1', 'batch-1', { layoutId: 'layout-1' }))
        .rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if batch does not belong to seller', async () => {
      prisma.qrBatch.findUnique.mockResolvedValue({ id: 'batch-1', sellerId: 'seller-2' });
      await expect(service.createPrintJob('seller-1', 'batch-1', { layoutId: 'layout-1' }))
        .rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if layout not found', async () => {
      prisma.qrBatch.findUnique.mockResolvedValue({ id: 'batch-1', sellerId: 'seller-1' });
      prisma.sellerPrintLayout.findUnique.mockResolvedValue(null);
      await expect(service.createPrintJob('seller-1', 'batch-1', { layoutId: 'layout-1' }))
        .rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if layout does not belong to seller', async () => {
      prisma.qrBatch.findUnique.mockResolvedValue({ id: 'batch-1', sellerId: 'seller-1' });
      prisma.sellerPrintLayout.findUnique.mockResolvedValue({ id: 'layout-1', sellerId: 'seller-2' });
      await expect(service.createPrintJob('seller-1', 'batch-1', { layoutId: 'layout-1' }))
        .rejects.toThrow(ForbiddenException);
    });

    it('should create a print job with layout snapshot', async () => {
      const batch = { id: 'batch-1', sellerId: 'seller-1', productId: 'prod-1', quantity: 10 };
      const layout = { id: 'layout-1', sellerId: 'seller-1', layoutJson: { width: 50 } };
      prisma.qrBatch.findUnique.mockResolvedValue(batch);
      prisma.sellerPrintLayout.findUnique.mockResolvedValue(layout);
      prisma.printJob.create.mockResolvedValue({ id: 'job-1' });

      await service.createPrintJob('seller-1', 'batch-1', { layoutId: 'layout-1' });

      expect(prisma.printJob.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          sellerId: 'seller-1',
          qrBatchId: 'batch-1',
          layoutId: 'layout-1',
          layoutSnapshot: layout.layoutJson,
        }),
      });
    });
  });

  describe('downloadPrintJob', () => {
    it('should increment downloadCount and return artifact', async () => {
      const job = { id: 'job-1', sellerId: 'seller-1', jobCode: 'PJ-1', qrBatchId: 'batch-1' };
      prisma.printJob.findUnique.mockResolvedValue(job);
      prisma.printJob.update.mockResolvedValue({ ...job, downloadCount: 1 });
      prisma.qrCode.findMany.mockResolvedValue([]);

      const result = await service.downloadPrintJob('seller-1', 'job-1');

      expect(prisma.printJob.update).toHaveBeenCalledWith({
        where: { id: 'job-1' },
        data: expect.objectContaining({
          downloadCount: { increment: 1 },
        }),
      });
      expect(result.fileName).toContain('PJ-1');
    });

    it('should throw ForbiddenException if job does not belong to seller', async () => {
      prisma.printJob.findUnique.mockResolvedValue({ id: 'job-1', sellerId: 'seller-2' });
      await expect(service.downloadPrintJob('seller-1', 'job-1'))
        .rejects.toThrow(ForbiddenException);
    });
  });
});
