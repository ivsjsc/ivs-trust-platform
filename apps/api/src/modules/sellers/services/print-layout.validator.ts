import { BadRequestException } from '@nestjs/common';
import { CreatePrintJobDto, PrintPreset } from '../dto/print-job.dto';

const PRESET_DIMENSIONS: Record<PrintPreset, { width: number; height: number; defaultRows: number; defaultColumns: number }> = {
  A3: { width: 297, height: 420, defaultRows: 8, defaultColumns: 6 },
  A4: { width: 210, height: 297, defaultRows: 6, defaultColumns: 4 },
  A5: { width: 148, height: 210, defaultRows: 4, defaultColumns: 3 },
  CUSTOM_SHEET: { width: 0, height: 0, defaultRows: 1, defaultColumns: 1 },
  ROLL_108MM: { width: 108, height: 0, defaultRows: 1, defaultColumns: 1 },
};

const DEFAULT_MARGINS = { top: 5, right: 5, bottom: 5, left: 5 };
const DEFAULT_GAPS = { horizontal: 2, vertical: 2 };
const MIN_LABEL_SIZE = 10;
const MAX_LABEL_SIZE = 500;

export interface ValidatedPrintLayout {
  preset: PrintPreset;
  pageWidthMm: number;
  pageHeightMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  rows: number;
  columns: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  gapHorizontalMm: number;
  gapVerticalMm: number;
}

export function validateAndNormalizePrintLayout(input: CreatePrintJobDto): ValidatedPrintLayout {
  const { preset } = input;
  
  if (!PRESET_DIMENSIONS[preset]) {
    throw new BadRequestException(`Invalid preset. Must be one of: ${Object.keys(PRESET_DIMENSIONS).join(', ')}`);
  }

  if (preset === 'ROLL_108MM') {
    return validateRoll108mmLayout(input);
  }

  if (preset === 'A3' || preset === 'A4' || preset === 'A5') {
    return validateStandardPresetLayout(input, preset);
  }

  return validateCustomSheetLayout(input);
}

function validateRoll108mmLayout(input: CreatePrintJobDto): ValidatedPrintLayout {
  const pageWidthMm = 108;
  const labelHeightMm = input.labelHeightMm || 80;
  
  if (labelHeightMm < MIN_LABEL_SIZE || labelHeightMm > MAX_LABEL_SIZE) {
    throw new BadRequestException(`labelHeightMm must be between ${MIN_LABEL_SIZE} and ${MAX_LABEL_SIZE}mm`);
  }

  const marginTopMm = input.marginTopMm ?? DEFAULT_MARGINS.top;
  const marginBottomMm = input.marginBottomMm ?? DEFAULT_MARGINS.bottom;
  const marginLeftMm = input.marginLeftMm ?? DEFAULT_MARGINS.left;
  const marginRightMm = input.marginRightMm ?? DEFAULT_MARGINS.right;

  const labelWidthMm = input.labelWidthMm ?? (pageWidthMm - marginLeftMm - marginRightMm);
  const availableWidth = pageWidthMm - marginLeftMm - marginRightMm;
  
  if (labelWidthMm > availableWidth) {
    throw new BadRequestException(
      `labelWidthMm (${labelWidthMm}mm) exceeds available width (${availableWidth}mm) for ROLL_108MM`
    );
  }

  const columns = input.columns ?? 1;
  if (columns !== 1) {
    throw new BadRequestException('ROLL_108MM preset must use columns=1 for roll label printing');
  }

  const rows = input.rows ?? 1;

  return {
    preset: 'ROLL_108MM',
    pageWidthMm,
    pageHeightMm: labelHeightMm,
    labelWidthMm,
    labelHeightMm,
    rows,
    columns,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    gapHorizontalMm: input.gapHorizontalMm ?? DEFAULT_GAPS.horizontal,
    gapVerticalMm: input.gapVerticalMm ?? DEFAULT_GAPS.vertical,
  };
}

function validateStandardPresetLayout(input: CreatePrintJobDto, preset: 'A3' | 'A4' | 'A5'): ValidatedPrintLayout {
  const presetDefaults = PRESET_DIMENSIONS[preset];
  const isLandscape = input.orientation === 'landscape';
  
  const pageWidthMm = isLandscape ? presetDefaults.height : presetDefaults.width;
  const pageHeightMm = isLandscape ? presetDefaults.width : presetDefaults.height;

  const marginTopMm = input.marginTopMm ?? DEFAULT_MARGINS.top;
  const marginRightMm = input.marginRightMm ?? DEFAULT_MARGINS.right;
  const marginBottomMm = input.marginBottomMm ?? DEFAULT_MARGINS.bottom;
  const marginLeftMm = input.marginLeftMm ?? DEFAULT_MARGINS.left;
  const gapHorizontalMm = input.gapHorizontalMm ?? DEFAULT_GAPS.horizontal;
  const gapVerticalMm = input.gapVerticalMm ?? DEFAULT_GAPS.vertical;

  const rows = input.rows ?? presetDefaults.defaultRows;
  const columns = input.columns ?? presetDefaults.defaultColumns;

  const availableWidth = pageWidthMm - marginLeftMm - marginRightMm - (columns - 1) * gapHorizontalMm;
  const availableHeight = pageHeightMm - marginTopMm - marginBottomMm - (rows - 1) * gapVerticalMm;

  const labelWidthMm = input.labelWidthMm ?? (availableWidth / columns);
  const labelHeightMm = input.labelHeightMm ?? (availableHeight / rows);

  const totalWidth = marginLeftMm + marginRightMm + columns * labelWidthMm + (columns - 1) * gapHorizontalMm;
  const totalHeight = marginTopMm + marginBottomMm + rows * labelHeightMm + (rows - 1) * gapVerticalMm;

  if (totalWidth > pageWidthMm + 0.1) {
    throw new BadRequestException(
      `Layout exceeds page width: ${totalWidth.toFixed(1)}mm > ${pageWidthMm}mm. Reduce label width, columns, or margins.`
    );
  }

  if (totalHeight > pageHeightMm + 0.1) {
    throw new BadRequestException(
      `Layout exceeds page height: ${totalHeight.toFixed(1)}mm > ${pageHeightMm}mm. Reduce label height, rows, or margins.`
    );
  }

  return {
    preset,
    pageWidthMm,
    pageHeightMm,
    labelWidthMm,
    labelHeightMm,
    rows,
    columns,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    gapHorizontalMm,
    gapVerticalMm,
  };
}

function validateCustomSheetLayout(input: CreatePrintJobDto): ValidatedPrintLayout {
  const pageWidthMm = input.pageWidthMm;
  const pageHeightMm = input.pageHeightMm;

  if (!pageWidthMm || pageWidthMm < MIN_LABEL_SIZE || pageWidthMm > MAX_LABEL_SIZE) {
    throw new BadRequestException(`pageWidthMm must be between ${MIN_LABEL_SIZE} and ${MAX_LABEL_SIZE}mm for CUSTOM_SHEET`);
  }

  if (!pageHeightMm || pageHeightMm < MIN_LABEL_SIZE || pageHeightMm > MAX_LABEL_SIZE) {
    throw new BadRequestException(`pageHeightMm must be between ${MIN_LABEL_SIZE} and ${MAX_LABEL_SIZE}mm for CUSTOM_SHEET`);
  }

  const labelWidthMm = input.labelWidthMm;
  const labelHeightMm = input.labelHeightMm;

  if (!labelWidthMm || labelWidthMm < MIN_LABEL_SIZE || labelWidthMm > MAX_LABEL_SIZE) {
    throw new BadRequestException(`labelWidthMm must be between ${MIN_LABEL_SIZE} and ${MAX_LABEL_SIZE}mm`);
  }

  if (!labelHeightMm || labelHeightMm < MIN_LABEL_SIZE || labelHeightMm > MAX_LABEL_SIZE) {
    throw new BadRequestException(`labelHeightMm must be between ${MIN_LABEL_SIZE} and ${MAX_LABEL_SIZE}mm`);
  }

  const rows = input.rows ?? 1;
  const columns = input.columns ?? 1;
  const marginTopMm = input.marginTopMm ?? DEFAULT_MARGINS.top;
  const marginRightMm = input.marginRightMm ?? DEFAULT_MARGINS.right;
  const marginBottomMm = input.marginBottomMm ?? DEFAULT_MARGINS.bottom;
  const marginLeftMm = input.marginLeftMm ?? DEFAULT_MARGINS.left;
  const gapHorizontalMm = input.gapHorizontalMm ?? DEFAULT_GAPS.horizontal;
  const gapVerticalMm = input.gapVerticalMm ?? DEFAULT_GAPS.vertical;

  const totalWidth = marginLeftMm + marginRightMm + columns * labelWidthMm + (columns - 1) * gapHorizontalMm;
  const totalHeight = marginTopMm + marginBottomMm + rows * labelHeightMm + (rows - 1) * gapVerticalMm;

  if (totalWidth > pageWidthMm + 0.1) {
    throw new BadRequestException(`Layout exceeds page width: ${totalWidth.toFixed(1)}mm > ${pageWidthMm}mm`);
  }

  if (totalHeight > pageHeightMm + 0.1) {
    throw new BadRequestException(`Layout exceeds page height: ${totalHeight.toFixed(1)}mm > ${pageHeightMm}mm`);
  }

  return {
    preset: 'CUSTOM_SHEET',
    pageWidthMm,
    pageHeightMm,
    labelWidthMm,
    labelHeightMm,
    rows,
    columns,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    gapHorizontalMm,
    gapVerticalMm,
  };
}
