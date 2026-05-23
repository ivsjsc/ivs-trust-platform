import { QrStatus } from '@ivs/shared-types';

export const QR_STATUS_TRANSITIONS: Record<QrStatus, readonly QrStatus[]> = {
  [QrStatus.CREATED]: [QrStatus.PENDING_PRINT, QrStatus.VOIDED, QrStatus.EXPIRED, QrStatus.LOCKED],
  [QrStatus.PENDING_PRINT]: [QrStatus.PRINTED, QrStatus.VOIDED, QrStatus.EXPIRED, QrStatus.LOCKED],
  [QrStatus.PRINTED]: [QrStatus.ACTIVATED, QrStatus.VOIDED, QrStatus.EXPIRED, QrStatus.LOCKED, QrStatus.RECALLED],
  [QrStatus.ACTIVATED]: [
    QrStatus.GENUINE,
    QrStatus.SUSPECT,
    QrStatus.VOIDED,
    QrStatus.EXPIRED,
    QrStatus.LOCKED,
    QrStatus.RECALLED
  ],
  [QrStatus.GENUINE]: [QrStatus.SUSPECT, QrStatus.VOIDED, QrStatus.EXPIRED, QrStatus.LOCKED, QrStatus.RECALLED],
  [QrStatus.SUSPECT]: [QrStatus.GENUINE, QrStatus.INVALID, QrStatus.VOIDED, QrStatus.LOCKED, QrStatus.RECALLED],
  [QrStatus.INVALID]: [],
  [QrStatus.VOIDED]: [],
  [QrStatus.EXPIRED]: [],
  [QrStatus.LOCKED]: [QrStatus.SUSPECT, QrStatus.VOIDED, QrStatus.EXPIRED, QrStatus.RECALLED],
  [QrStatus.RECALLED]: [QrStatus.VOIDED]
};

export function canTransitionQrStatus(from: QrStatus, to: QrStatus): boolean {
  return QR_STATUS_TRANSITIONS[from].includes(to);
}

export function assertQrStatusTransition(from: QrStatus, to: QrStatus): void {
  if (!canTransitionQrStatus(from, to)) {
    throw new Error(`Invalid QR status transition: ${from} -> ${to}`);
  }
}
