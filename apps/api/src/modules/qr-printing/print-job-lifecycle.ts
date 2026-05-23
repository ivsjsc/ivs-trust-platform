import { PrintJobStatus } from '@ivs/shared-types';

export const PRINT_JOB_STATUS_TRANSITIONS: Record<PrintJobStatus, readonly PrintJobStatus[]> = {
  [PrintJobStatus.DRAFT]: [PrintJobStatus.SUBMITTED],
  [PrintJobStatus.SUBMITTED]: [PrintJobStatus.APPROVED, PrintJobStatus.CANCELLED],
  [PrintJobStatus.APPROVED]: [PrintJobStatus.EXPORTING, PrintJobStatus.CANCELLED],
  [PrintJobStatus.EXPORTING]: [PrintJobStatus.EXPORTED, PrintJobStatus.FAILED],
  [PrintJobStatus.EXPORTED]: [PrintJobStatus.PRINTING],
  [PrintJobStatus.PRINTING]: [PrintJobStatus.PRINTED, PrintJobStatus.FAILED],
  [PrintJobStatus.PRINTED]: [PrintJobStatus.ACTIVATION_PENDING, PrintJobStatus.VOIDED],
  [PrintJobStatus.ACTIVATION_PENDING]: [PrintJobStatus.ACTIVATED, PrintJobStatus.VOIDED],
  [PrintJobStatus.ACTIVATED]: [],
  [PrintJobStatus.FAILED]: [],
  [PrintJobStatus.CANCELLED]: [],
  [PrintJobStatus.VOIDED]: []
};

export function canTransitionPrintJobStatus(from: PrintJobStatus, to: PrintJobStatus): boolean {
  return PRINT_JOB_STATUS_TRANSITIONS[from].includes(to);
}

export function assertPrintJobStatusTransition(from: PrintJobStatus, to: PrintJobStatus): void {
  if (!canTransitionPrintJobStatus(from, to)) {
    throw new Error(`Invalid print job status transition: ${from} -> ${to}`);
  }
}
