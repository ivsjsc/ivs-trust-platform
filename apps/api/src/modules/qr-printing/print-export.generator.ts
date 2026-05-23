import { createHash } from 'crypto';
import { PrintExportFormat } from '@ivs/shared-types';

export interface PrintExportRequest {
  printJobId: string;
  jobCode: string;
  format: PrintExportFormat;
  generatedBy: string;
  itemCount: number;
}

export interface PrintExportResult {
  format: PrintExportFormat;
  storageKey: string;
  checksum: string;
  fileSize: number;
  generatedAt: Date;
  generatedBy: string;
  metadataJson?: Record<string, unknown>;
}

export interface PrintExportGenerator {
  generate(input: PrintExportRequest): Promise<PrintExportResult>;
}

export class MockPrintExportGenerator implements PrintExportGenerator {
  async generate(input: PrintExportRequest): Promise<PrintExportResult> {
    const generatedAt = new Date();
    const extension = extensionForFormat(input.format);
    const storageKey = `mock-print-exports/${input.jobCode}/${input.format.toLowerCase()}.${extension}`;
    const checksum = createHash('sha256')
      .update(`${input.printJobId}:${input.jobCode}:${input.format}:${input.itemCount}`, 'utf8')
      .digest('hex');

    return {
      format: input.format,
      storageKey,
      checksum,
      fileSize: estimateFileSize(input.format, input.itemCount),
      generatedAt,
      generatedBy: input.generatedBy,
      metadataJson: {
        mock: true,
        itemCount: input.itemCount
      }
    };
  }
}

function extensionForFormat(format: PrintExportFormat): string {
  switch (format) {
    case PrintExportFormat.CSV:
      return 'csv';
    case PrintExportFormat.JSON:
      return 'json';
    case PrintExportFormat.PDF_MANIFEST:
      return 'pdf';
    case PrintExportFormat.PNG_ZIP:
    case PrintExportFormat.SVG_ZIP:
      return 'zip';
    default:
      return 'bin';
  }
}

function estimateFileSize(format: PrintExportFormat, itemCount: number): number {
  const safeItemCount = Math.max(0, itemCount);

  switch (format) {
    case PrintExportFormat.CSV:
      return 256 + safeItemCount * 96;
    case PrintExportFormat.JSON:
      return 512 + safeItemCount * 160;
    case PrintExportFormat.PDF_MANIFEST:
      return 1024 + safeItemCount * 220;
    case PrintExportFormat.PNG_ZIP:
      return 2048 + safeItemCount * 4096;
    case PrintExportFormat.SVG_ZIP:
      return 2048 + safeItemCount * 1536;
    default:
      return 256;
  }
}
