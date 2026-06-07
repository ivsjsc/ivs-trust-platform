import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import * as QRCode from 'qrcode';
import { QrCoreService } from '@ivs/qr-core';
import { CurrentUser, Roles } from '@ivs/auth-core';
import type { AuthenticatedUser } from '@ivs/auth-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { QR_CORE_SERVICE } from '../qr-core/qr-core.tokens';
import { PdfGeneratorService, QrLabelData } from './services/pdf-generator.service';
import { CreatePrintJobDto, PrintJobResponse } from './dto/print-job.dto';
import { CreatePrintLayoutDto } from './dto/print-layout.dto';
import { validateAndNormalizePrintLayout } from './services/print-layout.validator';

@Controller('/v1/sellers/me')
@Roles('SELLER', 'OWNER', 'ADMIN')
export class SellerQrController {
  constructor(
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService,
    private readonly prisma: PrismaService,
    private readonly productsService: ProductsService,
    private readonly pdfGeneratorService: PdfGeneratorService,
  ) {}

  private getSellerId(user: AuthenticatedUser): string {
    if (!user.sellerId) {
      throw new ForbiddenException('No seller profile linked to this user');
    }
    return user.sellerId;
  }

  @Put('products/:productId')
  async upsertSellerProduct(
    @Param('productId') productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: { name: string; brand?: string; category?: string; publicRef?: string },
  ) {
    const sellerId = this.getSellerId(user);
    return this.productsService.upsertExternalProduct({
      sellerId,
      productId,
      name: body.name,
      brand: body.brand,
      category: body.category,
      publicRef: body.publicRef,
      actorId: user.userId,
    });
  }

  @Get('dashboard')
  async getSellerDashboard(@CurrentUser() user: AuthenticatedUser) {
    const sellerId = this.getSellerId(user);

    const [totalProducts, totalQrBatches, totalQrCodes] = await Promise.all([
      this.prisma.product.count({ where: { sellerId } }),
      this.prisma.qrBatch.count({ where: { sellerId } }),
      this.prisma.qrCode.count({ where: { sellerId } }),
    ]);

    return {
      sellerId,
      totalProducts,
      totalQrBatches,
      totalQrCodes,
    };
  }

  @Get('qr-batches')
  async listQrBatches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);

    // Verify seller exists and is not REJECTED/SUSPENDED
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Seller profile not found');
    }
    if (seller.status === 'REJECTED' || seller.status === 'SUSPENDED') {
      throw new ForbiddenException('Seller account is not eligible to access QR batches');
    }

    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const [data, total] = await Promise.all([
      this.prisma.qrBatch.findMany({
        where: { sellerId },
        select: {
          id: true,
          productId: true,
          skuId: true,
          quantity: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.qrBatch.count({ where: { sellerId } }),
    ]);

    const productIds = [...new Set(data.map((b) => b.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, brand: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    return {
      data: data.map((b) => {
        const product = productMap.get(b.productId);
        return {
          id: b.id,
          productId: b.productId,
          productName: product?.name ?? b.productId,
          productBrand: product?.brand ?? null,
          skuId: b.skuId,
          quantity: b.quantity,
          status: b.status,
          createdAt: b.createdAt.toISOString(),
        };
      }),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Post('qr-batches')
  async createQrBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { productId: string; skuId?: string; quantity: number },
  ) {
    const sellerId = this.getSellerId(user);

    // Verify seller exists and check status for creation permissions
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Seller profile not found');
    }

    // Block REJECTED/SUSPENDED sellers
    if (seller.status === 'REJECTED' || seller.status === 'SUSPENDED') {
      throw new ForbiddenException('Seller account is not eligible to create QR batches');
    }

    // Policy: Only ACTIVE sellers can create QR batches in this phase
    // PENDING/UNDER_REVIEW/NEEDS_REVIEW sellers must complete verification first
    if (seller.status !== 'ACTIVE') {
      throw new ForbiddenException('Gian hàng chưa đủ điều kiện tạo batch QR. Vui lòng hoàn tất xác thực.');
    }

    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 10000) {
      throw new BadRequestException('quantity must be an integer between 1 and 10000');
    }

    // Validate product exists and belongs to seller
    const product = await this.prisma.product.findFirst({
      where: { id: body.productId, sellerId },
    });
    if (!product) {
      // Sản phẩm chưa được đồng bộ sang trust-platform (mới duyệt, Cloud Function chưa kịp chạy).
      // Frontend bắt mã PRODUCT_NOT_SYNCED để tự đồng bộ rồi thử lại.
      throw new BadRequestException({
        code: 'PRODUCT_NOT_SYNCED',
        message: 'Product not found or not owned by seller',
      });
    }

    // Validate SKU if provided
    if (body.skuId) {
      const sku = await this.prisma.productSku.findFirst({
        where: { id: body.skuId, productId: body.productId },
      });
      if (!sku) {
        throw new BadRequestException(`SKU '${body.skuId}' does not exist for this product`);
      }
    }

    const batch = await this.qrCoreService.createQrBatch({
      sellerId,
      productId: body.productId,
      skuId: body.skuId,
      quantity,
      actorId: user.userId,
    });

    // Sinh mã QR cho batch để file in có nội dung và verify hiển thị được thông tin sản phẩm.
    const serialNos = Array.from(
      { length: quantity },
      (_, index) => `${batch.id}-${String(index + 1).padStart(6, '0')}`,
    );
    await this.qrCoreService.generateQrCodesForBatch({
      batchRecordId: batch.id,
      productId: body.productId,
      skuId: body.skuId ?? body.productId,
      batchId: batch.id,
      sellerId,
      serialNos,
      productSummary: {
        productId: body.productId,
        skuId: body.skuId ?? body.productId,
        batchId: batch.id,
        name: product.name,
        brand: product.brand ?? undefined,
        publicRef: product.publicRef ?? undefined,
      },
      sellerSummary: {
        sellerId,
        displayName: seller?.displayName ?? product.name,
        verified: seller.status === 'ACTIVE',
        publicRef: seller?.code,
      },
    });

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId,
      quantity: batch.quantity,
      status: batch.status,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  @Get('qr-batches/:id')
  async getQrBatch(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sellerId = this.getSellerId(user);
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('QR batch not found or not owned by seller');
    }

    const product = await this.prisma.product.findUnique({
      where: { id: batch.productId },
      select: { name: true, brand: true },
    });

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      productName: product?.name ?? batch.productId,
      productBrand: product?.brand ?? null,
      skuId: batch.skuId,
      quantity: batch.quantity,
      status: batch.status,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  @Post('qr-batches/:id/activate')
  async activateQrBatch(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sellerId = this.getSellerId(user);
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('QR batch not found or not owned by seller');
    }

    const result = await this.qrCoreService.publishAndActivateBatch(id, user.userId);

    return {
      id: result.batch.id,
      sellerId: result.batch.sellerId,
      productId: result.batch.productId,
      skuId: result.batch.skuId,
      quantity: result.batch.quantity,
      status: result.batch.status,
      activated: result.activated,
      total: result.total,
      createdAt: result.batch.createdAt.toISOString(),
    };
  }

  @Get('qr-batches/:id/print-file')
  async getQrBatchPrintFile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('format') format?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const batch = await this.qrCoreService.getBatch(id);

    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('QR batch not found or not owned by seller');
    }

    const qrCodes = await this.qrCoreService.getCodesByBatchId(id);
    const items = qrCodes.map((qr) => ({
      publicCode: qr.publicCode,
      status: qr.status,
      serialNo: qr.serialNo,
    }));
    const printFormat = normalizePrintFormat(format);
    // Chỉ HTML cần render ảnh QR (SVG nội tuyến); ZPL có lệnh QR riêng của máy in.
    const qrSvgByCode = printFormat === 'html' ? await buildQrSvgMap(items) : undefined;
    const artifact = buildPrintArtifact(id, printFormat, items, qrSvgByCode);

    return {
      batchId: id,
      format: artifact.format,
      contentType: artifact.contentType,
      fileName: artifact.fileName,
      artifact: artifact.content
        ? {
            format: artifact.format,
            contentType: artifact.contentType,
            fileName: artifact.fileName,
            encoding: 'utf-8',
            content: artifact.content,
          }
        : null,
      qrCodes: items,
    };
  }

  @Post('qr-batches/:batchId/print-jobs')
  async createPrintJob(
    @Param('batchId') batchId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePrintJobDto,
    @Res() res: Response,
  ) {
    const sellerId = this.getSellerId(user);

    // Validate seller is ACTIVE
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Gian hàng chưa đủ điều kiện xuất file in tem QR. Vui lòng hoàn tất xác thực.');
    }
    if (seller.status !== 'ACTIVE') {
      throw new ForbiddenException('Gian hàng chưa đủ điều kiện xuất file in tem QR. Vui lòng hoàn tất xác thực.');
    }

    // Validate batch exists and belongs to seller
    const batch = await this.qrCoreService.getBatch(batchId);
    if (!batch || batch.sellerId !== sellerId) {
      throw new ForbiddenException('Bạn không có quyền xuất file in cho batch QR này.');
    }

    // Validate batch has QR codes
    const qrCodes = await this.qrCoreService.getCodesByBatchId(batchId);
    if (!qrCodes || qrCodes.length === 0) {
      throw new BadRequestException('QR batch không có mã QR nào để in');
    }

    // For Slice 1: only support A4 preset
    if (body.preset !== 'A4') {
      throw new BadRequestException('Hiện tại chỉ hỗ trợ khổ giấy A4. Các khổ giấy khác sẽ được hỗ trợ sau.');
    }

    // Validate and normalize print layout
    let layout;
    try {
      layout = validateAndNormalizePrintLayout(body);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Invalid print layout configuration');
    }

    // Build label data from existing QR codes (no regeneration)
    const verifyBaseUrl = process.env.QR_VERIFY_BASE_URL || 'https://qr.acfmart.vn';
    const labels: QrLabelData[] = qrCodes.map((qr) => ({
      publicCode: qr.publicCode,
      serialNo: qr.serialNo,
      productName: batch.productId, // Will be enriched below
      sku: batch.skuId || undefined,
      sellerName: seller.displayName || undefined,
      batchCode: batchId.slice(0, 8),
      verifyUrl: `${verifyBaseUrl}/verify/${qr.publicCode}`,
    }));

    // Enrich with product name if available
    if (batch.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: batch.productId },
        select: { name: true },
      });
      if (product) {
        labels.forEach((label) => {
          label.productName = product.name;
        });
      }
    }

    // Generate PDF
    try {
      const pdfBuffer = await this.pdfGeneratorService.generatePdf({
        layout,
        labels,
        contentToggles: body.contentToggles,
      });

      // Generate filename: qrverified-{batchCode}-A4-{yyyyMMdd-HHmm}.pdf
      const now = new Date();
      const timestamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 12);
      const batchCode = batchId.slice(0, 8);
      const fileName = `qrverified-${batchCode}-A4-${timestamp}.pdf`;

      // TODO: Add audit log when audit service is available
      // await this.auditService.log({
      //   action: 'PRINT_JOB_CREATED',
      //   sellerId,
      //   batchId,
      //   fileName,
      //   preset: body.preset,
      //   quantity: qrCodes.length,
      // });

      // Return PDF as downloadable file
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(pdfBuffer);
    } catch (error) {
      // TODO: Add audit log for failure
      throw new BadRequestException('Server IVS Trust đang lỗi khi tạo file PDF. Vui lòng thử lại sau.');
    }
  }

  @Get('qr-print-jobs')
  async listPrintJobs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('batchId') batchId?: string,
  ) {
    const sellerId = this.getSellerId(user);

    // Validate seller exists
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Seller profile not found');
    }

    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    // Build where clause: always scoped to seller, optionally filter by batchId
    const where: any = { sellerId };
    if (batchId) {
      where.batchId = batchId;
    }

    const [data, total] = await Promise.all([
      this.prisma.sellerPrintJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.sellerPrintJob.count({ where }),
    ]);

    return {
      data: data.map((job) => ({
        id: job.id,
        sellerId: job.sellerId,
        batchId: job.batchId,
        layoutId: job.layoutId,
        status: job.status,
        preset: job.preset,
        orientation: job.orientation,
        contentToggles: job.contentToggles,
        pdfUrl: job.pdfUrl,
        pdfKey: job.pdfKey,
        generatedAt: job.generatedAt?.toISOString(),
        downloadedAt: job.downloadedAt?.toISOString(),
        downloadCount: job.downloadCount,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('qr-print-jobs/:jobId')
  async getPrintJob(
    @Param('jobId') jobId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sellerId = this.getSellerId(user);

    // Fetch job and verify ownership
    const job = await this.prisma.sellerPrintJob.findUnique({
      where: { id: jobId },
    });

    if (!job || job.sellerId !== sellerId) {
      throw new ForbiddenException('Print job not found or not owned by seller');
    }

    return {
      id: job.id,
      sellerId: job.sellerId,
      batchId: job.batchId,
      layoutId: job.layoutId,
      status: job.status,
      preset: job.preset,
      orientation: job.orientation,
      contentToggles: job.contentToggles,
      pdfUrl: job.pdfUrl,
      pdfKey: job.pdfKey,
      generatedAt: job.generatedAt?.toISOString(),
      downloadedAt: job.downloadedAt?.toISOString(),
      downloadCount: job.downloadCount,
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
    };
  }

  @Post('qr-print-layouts')
  async createPrintLayout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePrintLayoutDto,
  ) {
    const sellerId = this.getSellerId(user);

    // Validate seller exists
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Seller profile not found');
    }

    // Validate preset
    const validPresets = ['A3', 'A4', 'A5', 'CUSTOM_SHEET', 'ROLL_108MM'];
    if (!validPresets.includes(body.preset)) {
      throw new BadRequestException(`preset must be one of: ${validPresets.join(', ')}`);
    }

    // Validate orientation
    const validOrientations = ['portrait', 'landscape'];
    if (body.orientation && !validOrientations.includes(body.orientation)) {
      throw new BadRequestException(`orientation must be one of: ${validOrientations.join(', ')}`);
    }

    // Create layout
    const layout = await this.prisma.sellerPrintLayout.create({
      data: {
        sellerId,
        name: body.name,
        preset: body.preset,
        orientation: body.orientation || 'portrait',
        pageWidthMm: body.pageWidthMm ?? null,
        pageHeightMm: body.pageHeightMm ?? null,
        labelWidthMm: body.labelWidthMm ?? null,
        labelHeightMm: body.labelHeightMm ?? null,
        rows: body.rows ?? 5,
        columns: body.columns ?? 2,
        marginTopMm: body.marginTopMm ?? 10,
        marginRightMm: body.marginRightMm ?? 10,
        marginBottomMm: body.marginBottomMm ?? 10,
        marginLeftMm: body.marginLeftMm ?? 10,
        gapHorizontalMm: body.gapHorizontalMm ?? 5,
        gapVerticalMm: body.gapVerticalMm ?? 5,
        showQrCode: body.showQrCode ?? true,
        showProductName: body.showProductName ?? true,
        showSku: body.showSku ?? false,
        showSerialCode: body.showSerialCode ?? true,
        showSellerName: body.showSellerName ?? false,
        showBatchCode: body.showBatchCode ?? false,
        showBranding: body.showBranding ?? true,
        showScanText: body.showScanText ?? true,
      },
    });

    return {
      id: layout.id,
      sellerId: layout.sellerId,
      name: layout.name,
      preset: layout.preset,
      orientation: layout.orientation,
      paperWidth: layout.pageWidthMm ? Number(layout.pageWidthMm) : null,
      paperHeight: layout.pageHeightMm ? Number(layout.pageHeightMm) : null,
      qrSize: 20, // Default QR size in mm
      columns: layout.columns,
      rows: layout.rows,
      marginTop: Number(layout.marginTopMm),
      marginBottom: Number(layout.marginBottomMm),
      marginLeft: Number(layout.marginLeftMm),
      marginRight: Number(layout.marginRightMm),
      spacingX: Number(layout.gapHorizontalMm),
      spacingY: Number(layout.gapVerticalMm),
      showQrCode: layout.showQrCode,
      showProductName: layout.showProductName,
      showSku: layout.showSku,
      showSerialCode: layout.showSerialCode,
      showSellerName: layout.showSellerName,
      showBatchCode: layout.showBatchCode,
      showBranding: layout.showBranding,
      showScanText: layout.showScanText,
      createdAt: layout.createdAt.toISOString(),
      updatedAt: layout.updatedAt.toISOString(),
    };
  }

  @Get('qr-print-layouts')
  async listPrintLayouts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);

    // Validate seller exists
    const seller = await this.prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new ForbiddenException('Seller profile not found');
    }

    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const [data, total] = await Promise.all([
      this.prisma.sellerPrintLayout.findMany({
        where: { sellerId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.sellerPrintLayout.count({ where: { sellerId } }),
    ]);

    return {
      data: data.map((layout) => ({
        id: layout.id,
        sellerId: layout.sellerId,
        name: layout.name,
        preset: layout.preset,
        orientation: layout.orientation,
        paperWidth: layout.pageWidthMm ? Number(layout.pageWidthMm) : null,
        paperHeight: layout.pageHeightMm ? Number(layout.pageHeightMm) : null,
        qrSize: 20, // Default QR size in mm
        columns: layout.columns,
        rows: layout.rows,
        marginTop: Number(layout.marginTopMm),
        marginBottom: Number(layout.marginBottomMm),
        marginLeft: Number(layout.marginLeftMm),
        marginRight: Number(layout.marginRightMm),
        spacingX: Number(layout.gapHorizontalMm),
        spacingY: Number(layout.gapVerticalMm),
        showQrCode: layout.showQrCode,
        showProductName: layout.showProductName,
        showSku: layout.showSku,
        showSerialCode: layout.showSerialCode,
        showSellerName: layout.showSellerName,
        showBatchCode: layout.showBatchCode,
        showBranding: layout.showBranding,
        showScanText: layout.showScanText,
        createdAt: layout.createdAt.toISOString(),
        updatedAt: layout.updatedAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('verification-logs')
  async listSellerVerificationLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const sellerQrCodes = await this.prisma.qrCode.findMany({
      where: { sellerId },
      select: { id: true },
    });
    const qrCodeIds = sellerQrCodes.map((q) => q.id);

    if (qrCodeIds.length === 0) {
      return { data: [], total: 0, page: Number(page) || 1, limit: take };
    }

    const [data, total] = await Promise.all([
      this.prisma.scanLog.findMany({
        where: { qrCodeId: { in: qrCodeIds } },
        select: {
          id: true,
          publicCode: true,
          result: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanLog.count({ where: { qrCodeId: { in: qrCodeIds } } }),
    ]);

    return {
      data: data.map((l) => ({
        id: l.id,
        publicCode: l.publicCode,
        result: l.result,
        createdAt: l.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('suspicious-alerts')
  async listSellerSuspiciousAlerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const sellerId = this.getSellerId(user);
    const take = Math.min(Number(limit) || 20, 100);
    const skip = ((Number(page) || 1) - 1) * take;

    const sellerQrCodes = await this.prisma.qrCode.findMany({
      where: { sellerId },
      select: { id: true },
    });
    const qrCodeIds = sellerQrCodes.map((q) => q.id);

    if (qrCodeIds.length === 0) {
      return { data: [], total: 0, page: Number(page) || 1, limit: take };
    }

    const [data, total] = await Promise.all([
      this.prisma.scanRiskEvent.findMany({
        where: { qrCodeId: { in: qrCodeIds } },
        select: {
          id: true,
          ruleCode: true,
          severity: true,
          message: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.scanRiskEvent.count({ where: { qrCodeId: { in: qrCodeIds } } }),
    ]);

    return {
      data: data.map((a) => ({
        id: a.id,
        ruleCode: a.ruleCode,
        severity: a.severity,
        message: a.message,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      })),
      total,
      page: Number(page) || 1,
      limit: take,
    };
  }

  @Get('printer-profile')
  async getPrinterProfile(@CurrentUser() user: AuthenticatedUser) {
    const sellerId = this.getSellerId(user);
    const seller = await this.prisma.seller.findUnique({
      where: { id: sellerId },
      select: { id: true, displayName: true, metadata: true },
    });

    return {
      sellerId,
      displayName: seller?.displayName,
      printerConfig: (seller?.metadata as any)?.printerConfig ?? null,
    };
  }

  @Patch('printer-profile')
  async updatePrinterProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdatePrinterProfileDto,
  ) {
    const sellerId = this.getSellerId(user);
    const existing = await this.prisma.seller.findUnique({
      where: { id: sellerId },
      select: { id: true, displayName: true, metadata: true },
    });

    if (!existing) {
      throw new ForbiddenException('No seller profile linked to this user');
    }

    const printerConfig = normalizePrinterConfig(body);
    const metadata = isPlainRecord(existing.metadata) ? existing.metadata : {};
    const seller = await this.prisma.seller.update({
      where: { id: sellerId },
      data: {
        metadata: {
          ...metadata,
          printerConfig,
        } as any,
      },
      select: { id: true, displayName: true, metadata: true },
    });

    return {
      sellerId,
      displayName: seller.displayName,
      printerConfig: (seller.metadata as any)?.printerConfig ?? null,
    };
  }
}

interface UpdatePrinterProfileDto {
  printerConfig?: unknown;
  printerModel?: unknown;
  connectionType?: unknown;
  ipAddress?: unknown;
  dpi?: unknown;
  labelWidth?: unknown;
  labelHeight?: unknown;
  preferredFormat?: unknown;
  templateId?: unknown;
}

interface PrintQrItem {
  publicCode: string;
  status: string;
  serialNo: string;
}

type PrintArtifactFormat = 'json' | 'html' | 'zpl';

function normalizePrinterConfig(body: unknown): Record<string, unknown> {
  if (!isPlainRecord(body)) {
    throw new BadRequestException('Printer profile payload must be an object');
  }

  const source = body.printerConfig === undefined ? body : body.printerConfig;
  if (!isPlainRecord(source)) {
    throw new BadRequestException('printerConfig must be an object');
  }

  const config: Record<string, unknown> = {};

  if ('printerModel' in source) {
    config.printerModel = readOptionalString(source.printerModel, 'printerModel', 100);
  }

  if ('connectionType' in source) {
    const value = readOptionalString(source.connectionType, 'connectionType', 16);
    if (value !== 'usb' && value !== 'lan') {
      throw new BadRequestException('connectionType must be usb or lan');
    }
    config.connectionType = value;
  }

  if ('ipAddress' in source) {
    config.ipAddress =
      source.ipAddress === null || source.ipAddress === ''
        ? null
        : readOptionalString(source.ipAddress, 'ipAddress', 64);
  }

  if ('dpi' in source) {
    config.dpi = readNumberInRange(source.dpi, 'dpi', 72, 1200);
  }

  if ('labelWidth' in source) {
    config.labelWidth = readNumberInRange(source.labelWidth, 'labelWidth', 5, 500);
  }

  if ('labelHeight' in source) {
    config.labelHeight = readNumberInRange(source.labelHeight, 'labelHeight', 5, 500);
  }

  if ('preferredFormat' in source) {
    const value = readOptionalString(source.preferredFormat, 'preferredFormat', 16);
    if (!['json', 'html', 'zpl'].includes(value)) {
      throw new BadRequestException('preferredFormat must be json, html, or zpl');
    }
    config.preferredFormat = value;
  }

  if ('templateId' in source) {
    config.templateId = readOptionalString(source.templateId, 'templateId', 128);
  }

  if (Object.keys(config).length === 0) {
    throw new BadRequestException('Printer profile payload does not contain supported fields');
  }

  return config;
}

function readOptionalString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new BadRequestException(`${field} must not be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new BadRequestException(`${field} is too long`);
  }
  return trimmed;
}

function readNumberInRange(value: unknown, field: string, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new BadRequestException(`${field} must be between ${min} and ${max}`);
  }
  return parsed;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizePrintFormat(value: string | undefined): PrintArtifactFormat {
  const normalized = (value ?? 'json').toLowerCase();
  if (normalized === 'json' || normalized === 'html' || normalized === 'zpl') {
    return normalized;
  }
  if (normalized === 'pdf') {
    return 'html';
  }
  throw new BadRequestException('format must be json, html, zpl, or pdf');
}

export function verifyUrlFor(publicCode: string): string {
  const verifyBaseUrl = process.env.QR_VERIFY_BASE_URL || 'https://qr.acfmart.vn';
  return `${verifyBaseUrl}/verify/${encodeURIComponent(publicCode)}`;
}

export async function buildQrSvgMap(qrCodes: PrintQrItem[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const qr of qrCodes) {
    const svg = await QRCode.toString(verifyUrlFor(qr.publicCode), {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
    });
    map.set(qr.publicCode, svg);
  }
  return map;
}

function buildPrintArtifact(
  batchId: string,
  format: PrintArtifactFormat,
  qrCodes: PrintQrItem[],
  qrSvgByCode?: Map<string, string>,
) {
  if (format === 'zpl') {
    return {
      format,
      contentType: 'application/vnd.zebra-zpl',
      fileName: `ivs-qr-batch-${batchId}.zpl`,
      content: buildZpl(batchId, qrCodes),
    };
  }

  if (format === 'html') {
    return {
      format,
      contentType: 'text/html; charset=utf-8',
      fileName: `ivs-qr-batch-${batchId}.html`,
      content: buildHtmlLabels(batchId, qrCodes, qrSvgByCode),
    };
  }

  return {
    format,
    contentType: 'application/json; charset=utf-8',
    fileName: `ivs-qr-batch-${batchId}.json`,
    content: null,
  };
}

function buildZpl(batchId: string, qrCodes: PrintQrItem[]): string {
  const verifyBaseUrl = process.env.QR_VERIFY_BASE_URL || 'https://qr.acfmart.vn';
  return qrCodes
    .map((qr, index) => {
      const y = 32 + (index % 2) * 360;
      const verifyUrl = `${verifyBaseUrl}/verify/${encodeURIComponent(qr.publicCode)}`;
      return [
        '^XA',
        '^CI28',
        `^FO32,${y}^A0N,28,28^FDQRVerified by IVS^FS`,
        `^FO32,${y + 36}^A0N,22,22^FDSerial: ${escapeZpl(qr.serialNo)}^FS`,
        `^FO32,${y + 68}^BQN,2,6^FDLA,${verifyUrl}^FS`,
        `^FO210,${y + 84}^A0N,18,18^FD${escapeZpl(qr.publicCode)}^FS`,
        '^XZ',
      ].join('\n');
    })
    .join('\n');
}

export function buildHtmlLabels(batchId: string, qrCodes: PrintQrItem[], qrSvgByCode?: Map<string, string>): string {
  const labels = qrCodes
    .map((qr) => {
      const verifyUrl = verifyUrlFor(qr.publicCode);
      const qrSvg = qrSvgByCode?.get(qr.publicCode) ?? '';
      return `<article class="label"><div class="qr">${qrSvg}</div><div class="info"><div class="brand">QRVerified by IVS</div><div class="serial">Serial: ${escapeHtml(qr.serialNo)}</div><div class="url">${escapeHtml(verifyUrl)}</div><div class="code">${escapeHtml(qr.publicCode)}</div></div></article>`;
    })
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>IVS QR Batch ${escapeHtml(batchId)}</title><style>@page{size:50mm 30mm;margin:0}body{margin:0;font-family:Arial,sans-serif}.sheet{display:flex;flex-wrap:wrap}.label{box-sizing:border-box;width:50mm;height:30mm;padding:2mm;border:1px dashed #999;display:flex;align-items:center;gap:2mm;break-inside:avoid}.qr{flex:0 0 auto;width:24mm;height:24mm}.qr svg{width:100%;height:100%;display:block}.info{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:0.8mm}.brand{font-size:9px;font-weight:700}.serial{font-size:8px;font-weight:700}.url{font-size:6.5px;line-height:1.2;overflow-wrap:anywhere}.code{font-size:6px;color:#444;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style></head><body><main class="sheet">${labels}</main></body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function escapeZpl(value: string): string {
  return value.replace(/[\^~]/g, '');
}
