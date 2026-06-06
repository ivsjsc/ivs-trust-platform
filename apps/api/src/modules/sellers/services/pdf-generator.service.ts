import { Injectable, Logger } from '@nestjs/common';
import * as QRCode from 'qrcode';
import puppeteer from 'puppeteer';
import { ValidatedPrintLayout } from './print-layout.validator';
import { PrintContentToggles } from '../dto/print-job.dto';

export interface QrLabelData {
  publicCode: string;
  serialNo: string;
  productName?: string;
  sku?: string;
  sellerName?: string;
  batchCode?: string;
  verifyUrl: string;
}

export interface PdfGenerationInput {
  layout: ValidatedPrintLayout;
  labels: QrLabelData[];
  contentToggles?: PrintContentToggles;
}

@Injectable()
export class PdfGeneratorService {
  private readonly logger = new Logger(PdfGeneratorService.name);

  async generatePdf(input: PdfGenerationInput): Promise<Buffer> {
    const { layout, labels, contentToggles } = input;
    
    this.logger.log(`Generating PDF with ${labels.length} labels, preset: ${layout.preset}`);

    // Generate QR SVGs first
    const qrSvgs = await this.generateQrSvgs(labels);

    // Generate HTML template with QR codes
    const html = this.buildPdfHtml(layout, labels, qrSvgs, contentToggles);
    
    // Use Puppeteer to render HTML and generate real PDF
    const browser = await puppeteer.launch({
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-zygote'
      ]
    });

    try {
      const page = await browser.newPage();

      // Set content with wait for rendering
      await page.setContent(html, {
        waitUntil: 'networkidle0',
        timeout: 30000
      });

      // Generate PDF with exact page dimensions
      const pdfBuffer = await page.pdf({
        width: `${layout.pageWidthMm}mm`,
        height: `${layout.pageHeightMm}mm`,
        margin: {
          top: `${layout.marginTopMm}mm`,
          right: `${layout.marginRightMm}mm`,
          bottom: `${layout.marginBottomMm}mm`,
          left: `${layout.marginLeftMm}mm`,
        },
        printBackground: true,
        preferCSSPageSize: true,
      });

      return Buffer.from(pdfBuffer);
    } finally {
      await browser.close();
    }
  }

  private buildPdfHtml(
    layout: ValidatedPrintLayout,
    labels: QrLabelData[],
    qrSvgs: string[],
    contentToggles?: PrintContentToggles
  ): string {
    const toggles = {
      showQrCode: contentToggles?.showQrCode ?? true,
      showProductName: contentToggles?.showProductName ?? true,
      showSku: contentToggles?.showSku ?? false,
      showSerialCode: contentToggles?.showSerialCode ?? true,
      showSellerName: contentToggles?.showSellerName ?? false,
      showBatchCode: contentToggles?.showBatchCode ?? false,
      showBranding: contentToggles?.showBranding ?? true,
      showScanText: contentToggles?.showScanText ?? true,
    };

    // Build labels HTML with pre-generated QR codes
    const labelsHtml = labels
      .map((label, index) => {
        const qrSvg = qrSvgs[index] || '';
        return this.buildLabelHtml(label, qrSvg, toggles);
      })
      .join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page {
      size: ${layout.pageWidthMm}mm ${layout.pageHeightMm}mm;
      margin: ${layout.marginTopMm}mm ${layout.marginRightMm}mm ${layout.marginBottomMm}mm ${layout.marginLeftMm}mm;
    }
    
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: Arial, Helvetica, sans-serif;
    }
    
    .label-grid {
      display: grid;
      grid-template-columns: repeat(${layout.columns}, ${layout.labelWidthMm}mm);
      grid-template-rows: repeat(${layout.rows}, ${layout.labelHeightMm}mm);
      gap: ${layout.gapVerticalMm}mm ${layout.gapHorizontalMm}mm;
    }
    
    .label {
      width: ${layout.labelWidthMm}mm;
      height: ${layout.labelHeightMm}mm;
      padding: 2mm;
      border: 0.5px solid #ccc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1mm;
      page-break-inside: avoid;
      overflow: hidden;
    }
    
    .qr-code {
      flex: 0 0 auto;
      width: ${Math.min(layout.labelWidthMm * 0.6, layout.labelHeightMm * 0.5)}mm;
      height: ${Math.min(layout.labelWidthMm * 0.6, layout.labelHeightMm * 0.5)}mm;
    }
    
    .qr-code svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    
    .label-content {
      flex: 1 1 auto;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.5mm;
      text-align: center;
      overflow: hidden;
    }
    
    .brand {
      font-size: 7px;
      font-weight: 700;
      color: #1a1a1a;
    }
    
    .product-name {
      font-size: 6px;
      font-weight: 600;
      color: #333;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100%;
    }
    
    .serial {
      font-size: 6px;
      font-weight: 700;
      color: #000;
      font-family: 'Courier New', monospace;
    }
    
    .scan-text {
      font-size: 5px;
      color: #666;
      font-style: italic;
    }
    
    .sku, .seller, .batch {
      font-size: 5px;
      color: #555;
    }
  </style>
</head>
<body>
  <div class="label-grid">
    ${labelsHtml}
  </div>
</body>
</html>`;
  }

  private buildLabelHtml(
    label: QrLabelData,
    qrSvg: string,
    toggles: Record<string, boolean>
  ): string {
    const parts: string[] = [];

    if (toggles.showQrCode && qrSvg) {
      parts.push(`<div class="qr-code">${qrSvg}</div>`);
    }

    parts.push('<div class="label-content">');

    if (toggles.showBranding) {
      parts.push('<div class="brand">QRVerified by IVS</div>');
    }

    if (toggles.showProductName && label.productName) {
      parts.push(`<div class="product-name">${this.escapeHtml(label.productName)}</div>`);
    }

    if (toggles.showSku && label.sku) {
      parts.push(`<div class="sku">SKU: ${this.escapeHtml(label.sku)}</div>`);
    }

    if (toggles.showSerialCode) {
      parts.push(`<div class="serial">${this.escapeHtml(label.serialNo)}</div>`);
    }

    if (toggles.showSellerName && label.sellerName) {
      parts.push(`<div class="seller">${this.escapeHtml(label.sellerName)}</div>`);
    }

    if (toggles.showBatchCode && label.batchCode) {
      parts.push(`<div class="batch">Batch: ${this.escapeHtml(label.batchCode)}</div>`);
    }

    if (toggles.showScanText) {
      parts.push('<div class="scan-text">Quét để xác thực</div>');
    }

    parts.push('</div>');

    return `<div class="label">${parts.join('')}</div>`;
  }

  private async generateQrSvgs(labels: QrLabelData[]): Promise<string[]> {
    const svgs: string[] = [];

    for (const label of labels) {
      try {
        const svg = await QRCode.toString(label.verifyUrl, {
          type: 'svg',
          margin: 0,
          errorCorrectionLevel: 'M',
          width: 200,
        });
        svgs.push(svg);
      } catch (error) {
        this.logger.error(`Failed to generate QR for ${label.publicCode}`, error);
        svgs.push('');
      }
    }

    return svgs;
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
