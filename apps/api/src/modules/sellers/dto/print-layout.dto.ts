export interface CreatePrintLayoutDto {
  name: string;
  preset: string; // A3, A4, A5, CUSTOM_SHEET, ROLL_108MM
  orientation?: string; // portrait, landscape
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
  showQrCode?: boolean;
  showProductName?: boolean;
  showSku?: boolean;
  showSerialCode?: boolean;
  showSellerName?: boolean;
  showBatchCode?: boolean;
  showBranding?: boolean;
  showScanText?: boolean;
}
