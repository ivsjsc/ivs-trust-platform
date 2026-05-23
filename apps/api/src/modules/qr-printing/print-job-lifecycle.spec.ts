import { PrintJobStatus } from '@ivs/shared-types';
import {
  PRINT_JOB_STATUS_TRANSITIONS,
  assertPrintJobStatusTransition,
  canTransitionPrintJobStatus
} from './print-job-lifecycle';

describe('Print job lifecycle', () => {
  it('allows the official happy path', () => {
    const happyPath = [
      [PrintJobStatus.DRAFT, PrintJobStatus.SUBMITTED],
      [PrintJobStatus.SUBMITTED, PrintJobStatus.APPROVED],
      [PrintJobStatus.APPROVED, PrintJobStatus.EXPORTING],
      [PrintJobStatus.EXPORTING, PrintJobStatus.EXPORTED],
      [PrintJobStatus.EXPORTED, PrintJobStatus.PRINTING],
      [PrintJobStatus.PRINTING, PrintJobStatus.PRINTED],
      [PrintJobStatus.PRINTED, PrintJobStatus.ACTIVATION_PENDING],
      [PrintJobStatus.ACTIVATION_PENDING, PrintJobStatus.ACTIVATED]
    ] as const;

    for (const [from, to] of happyPath) {
      expect(canTransitionPrintJobStatus(from, to)).toBe(true);
      expect(() => assertPrintJobStatusTransition(from, to)).not.toThrow();
    }
  });

  it('allows official failure, cancel, and void paths', () => {
    const exceptionPaths = [
      [PrintJobStatus.SUBMITTED, PrintJobStatus.CANCELLED],
      [PrintJobStatus.APPROVED, PrintJobStatus.CANCELLED],
      [PrintJobStatus.EXPORTING, PrintJobStatus.FAILED],
      [PrintJobStatus.PRINTING, PrintJobStatus.FAILED],
      [PrintJobStatus.PRINTED, PrintJobStatus.VOIDED],
      [PrintJobStatus.ACTIVATION_PENDING, PrintJobStatus.VOIDED]
    ] as const;

    for (const [from, to] of exceptionPaths) {
      expect(canTransitionPrintJobStatus(from, to)).toBe(true);
      expect(() => assertPrintJobStatusTransition(from, to)).not.toThrow();
    }
  });

  it('rejects invalid shortcuts and terminal transitions', () => {
    expect(() => assertPrintJobStatusTransition(PrintJobStatus.DRAFT, PrintJobStatus.APPROVED)).toThrow(
      'Invalid print job status transition: DRAFT -> APPROVED'
    );
    expect(() => assertPrintJobStatusTransition(PrintJobStatus.EXPORTED, PrintJobStatus.PRINTED)).toThrow(
      'Invalid print job status transition: EXPORTED -> PRINTED'
    );
    expect(() => assertPrintJobStatusTransition(PrintJobStatus.ACTIVATED, PrintJobStatus.VOIDED)).toThrow(
      'Invalid print job status transition: ACTIVATED -> VOIDED'
    );
  });

  it('defines every status exactly once', () => {
    expect(Object.keys(PRINT_JOB_STATUS_TRANSITIONS).sort()).toEqual(Object.values(PrintJobStatus).sort());
  });
});
