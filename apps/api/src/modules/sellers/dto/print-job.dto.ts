export type PrintPreset = 'A3' | 'A4' | 'A5' | 'CUSTOM_SHEET' | 'ROLL_108MM';
export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintContentToggles {
  showQrCode?: boolean;
  showProductName?: boolean;
  showSku?: boolean;
  showSerialCode?: boolean;
  showSellerName?: boolean;
  showBatchCode?: boolean;
  showBranding?: boolean;
  showScanText?: boolean;
}

export interface CreatePrintJobDto {
  preset: PrintPreset;
  orientation?: PrintOrientation;
  pageWidthMm?: number;
  pageHeightMm?: number;
  labelWidthMm?: number;
  labelHeightMm?: number;
  rows?: number;
  columns?: number;
  marginTopMm?: number;
  marginRightMm?: number;
  marginBottomMm?: number;
  marginLeftMm?: number;
  gapHorizontalMm?: number;
  gapVerticalMm?: number;
  copiesPerQr?: number;
  contentToggles?: PrintContentToggles;
}

export interface PrintJobResponse {
  id: string;
  jobCode: string;
  batchId: string;
  status: string;
  preset: PrintPreset;
  quantity: number;
  createdAt: string;
  completedAt?: string | null;
  downloadUrl?: string | null;
}
