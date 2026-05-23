# Architecture

## Scope

This repository starts with QRVerified Core and prepares the backend for broader IVS Trust Platform modules. The current implementation intentionally excludes real blockchain, Firebase, VNeID, banking, PSP, and logistics integrations.

## Runtime Components

- `apps/api`: NestJS REST API. Public verification is exposed at `GET /v1/verify/:code`.
- `apps/worker`: BullMQ worker shell. The first queue is reserved for future QR anchoring jobs.
- PostgreSQL: system of record through Prisma.
- Redis: rate limiting, queue backend, and atomic anti-clone scan counters.

## Domain Packages

- `packages/qr-core`: QR lifecycle, product hash, HMAC signing/verification, QR service, repository contracts, mock blockchain anchoring.
- `packages/audit-core`: append-only audit logging interface, repository contract, and service.
- `packages/shared-types`: shared enums and safe public response types.
- `packages/common`: deterministic canonical JSON and utility helpers.
- `packages/auth-core`: initial auth domain placeholder.

## QRVerified Flow

```mermaid
flowchart LR
  A["Create QR batch"] --> B["Generate QR codes"]
  B --> C["Print workflow"]
  C --> D["Activate QR code"]
  D --> E["Public verify"]
  E --> F["Scan log"]
  D --> G["Audit log"]
  E --> G
```

## State Model

Happy path:

`CREATED -> PENDING_PRINT -> PRINTED -> ACTIVATED -> GENUINE`

Risk states:

`SUSPECT`, `INVALID`, `VOIDED`, `EXPIRED`, `LOCKED`, `RECALLED`

All state changes go through QR Core service methods and append a QR status log plus audit log.

## Admin QR Batch Boundary

Internal QR batch operations are exposed only through guarded admin endpoints under `/v1/admin`. Sellers and public clients cannot generate QR codes directly. Admin QR batch create, generate, print, activate, lock, and void operations call `QrCoreService`; lifecycle transitions append QR status logs and audit logs.

The current `AdminGuard` is a placeholder for RBAC. It requires an admin role header in development and must be replaced with the production auth/RBAC guard before public deployment.

## Anti-Clone Race Hardening

Public verification uses Redis for the scan-frequency anti-clone rule. Each eligible scan increments an atomic counter with key `qrscan:{publicCode}:{windowStart}`. When the counter exceeds the threshold, only the process that acquires `qrscan:suspect-lock:{qrCodeId}:{windowStart}` with `SET NX EX` may mark the QR `SUSPECT`.

Risk events use dedupe key `SCAN_FREQUENCY:{qrCodeId}:{windowStart}`. If Redis is unavailable, public verification continues with the current QR status and skips automatic suspect marking instead of falling back to unsafe local state.

## Audit Append-Only Boundary

Audit writes go through `AuditLogService` or `AuditLogger.append()`. The repository contract exposes only create and find methods. It does not expose update, delete, deleteMany, or upsert methods.

## Adapter Boundaries

The first implementation includes only interfaces and mocks for external capabilities. Real providers must be added behind adapters so QR Core remains testable and deterministic.

- Blockchain anchoring: `BlockchainAnchoringAdapter`, `MockBlockchainAnchoringAdapter`
- Identity/KYC, payment, banking, logistics: reserved module boundaries only
