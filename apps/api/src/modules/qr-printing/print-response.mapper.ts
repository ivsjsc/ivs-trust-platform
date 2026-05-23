const QR_SECRET_FIELDS = new Set(['qrToken', 'qrTokenHash', 'signature', 'hmacKid', 'productHash', 'passwordHash']);

export function sanitizePrintResponse<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePrintResponse(item)) as T;
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (!QR_SECRET_FIELDS.has(key)) {
      sanitized[key] = sanitizePrintResponse(nested);
    }
  }

  return sanitized as T;
}

export function toSafePrintJobResponse(printJob: Record<string, unknown>): Record<string, unknown> {
  return sanitizePrintResponse({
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
    approvedAt: toIsoString(printJob.approvedAt),
    exportedAt: toIsoString(printJob.exportedAt),
    printedAt: toIsoString(printJob.printedAt),
    activatedAt: toIsoString(printJob.activatedAt),
    cancelledAt: toIsoString(printJob.cancelledAt),
    failureReason: printJob.failureReason,
    createdAt: toIsoString(printJob.createdAt),
    updatedAt: toIsoString(printJob.updatedAt)
  });
}

export function toSafePrintExportFileResponse(exportFile: Record<string, unknown>): Record<string, unknown> {
  return sanitizePrintResponse({
    id: exportFile.id,
    printJobId: exportFile.printJobId,
    format: exportFile.format,
    storageKey: exportFile.storageKey,
    checksum: exportFile.checksum,
    fileSize: exportFile.fileSize,
    generatedAt: toIsoString(exportFile.generatedAt),
    generatedBy: exportFile.generatedBy,
    createdAt: toIsoString(exportFile.createdAt)
  });
}

function toIsoString(value: unknown): string | undefined {
  return value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : undefined;
}
