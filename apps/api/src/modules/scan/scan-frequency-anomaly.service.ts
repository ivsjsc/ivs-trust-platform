import { Injectable } from '@nestjs/common';

export const SCAN_FREQUENCY_RULE_CODE = 'SCAN_FREQUENCY_ANOMALY';

export interface ScanFrequencyAnomalyInput {
  count: number;
  maxScans: number;
  windowSeconds: number;
}

export interface ScanFrequencyAnomalyResult extends ScanFrequencyAnomalyInput {
  anomalous: boolean;
}

@Injectable()
export class ScanFrequencyAnomalyService {
  evaluate(input: ScanFrequencyAnomalyInput): ScanFrequencyAnomalyResult {
    return {
      ...input,
      anomalous: input.count > input.maxScans
    };
  }

  getWindowSeconds(): number {
    return readPositiveNumber(process.env.SCAN_FREQUENCY_WINDOW_SECONDS, 60);
  }

  getMaxScans(): number {
    return readPositiveNumber(process.env.SCAN_FREQUENCY_MAX_SCANS, 5);
  }
}

function readPositiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
