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
  A["Seller KYC approved"] --> B["Product submitted"]
  B --> C["AI screening"]
  C --> D["Moderator review"]
  D --> E["Expert review"]
  E --> F["QR batch request"]
  F --> G["Admin approval"]
  G --> H["QR Core creates batch/codes"]
  H --> I["Print and activate"]
  I --> J["Public verify"]
  J --> K["Scan log"]
  G --> L["Audit log"]
  J --> L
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

## Phase 3 QR Printing Boundary

QR printing is modeled as an admin-only workflow built around print templates, printer devices, print jobs, print job items, and print export files. The existing `qr_print_jobs` table is reused for the official `PrintJob` model to avoid duplicate print-job concepts.

The print job lifecycle is:

`DRAFT -> SUBMITTED -> APPROVED -> EXPORTING -> EXPORTED -> PRINTING -> PRINTED -> ACTIVATION_PENDING -> ACTIVATED`

Printing endpoints must only return sanitized responses and must not expose QR token material, HMAC metadata, product hashes, or HMAC secrets. Phase 3 foundation uses a mock export generator and does not integrate real printers or file renderers.

Admin compliance APIs are planned under `/v1/admin/compliance`. They reuse existing audit and QR status logs instead of creating a duplicate compliance event store.

## Phase 2 Trust Gate

QR issuance now goes through a request-and-approval gate:

- Seller KYC must be `APPROVED`.
- Product must be `APPROVED` by the three-layer moderation workflow.
- Product batch must be valid and active.
- Serials must be valid when the batch requires serial-level issuance.

Seller endpoints can request QR batches, but only admin approval calls QR Core generation.

## Seller KYC And Product Moderation

Seller KYC uses `EKycProvider` with `MockEKycProvider` in this phase. It stores document metadata and redacted provider output only; raw biometric data and sensitive raw provider payloads are out of scope.

Product moderation uses `AivyAiModerationProvider` with `MockAivyAiModerationProvider`. The enforced sequence is AI screening, moderator review, then expert review. Moderator and expert actions cannot skip earlier steps.

## Anti-Clone Race Hardening

Public verification uses Redis for the scan-frequency anti-clone rule. Each eligible scan increments an atomic counter with key `qrscan:{publicCode}:{windowStart}`. When the counter exceeds the threshold, only the process that acquires `qrscan:suspect-lock:{qrCodeId}:{windowStart}` with `SET NX EX` may mark the QR `SUSPECT`.

Risk events use dedupe key `SCAN_FREQUENCY:{qrCodeId}:{windowStart}`. If Redis is unavailable, public verification continues with the current QR status and skips automatic suspect marking instead of falling back to unsafe local state.

## Audit Append-Only Boundary

Audit writes go through `AuditLogService` or `AuditLogger.append()`. The repository contract exposes only create and find methods. It does not expose update, delete, deleteMany, or upsert methods.

## Adapter Boundaries

The first implementation includes only interfaces and mocks for external capabilities. Real providers must be added behind adapters so QR Core remains testable and deterministic.

- Blockchain anchoring: `BlockchainAnchoringAdapter`, `MockBlockchainAnchoringAdapter`
- KYC: `EKycProvider`, `MockEKycProvider`
- Product AI screening: `AivyAiModerationProvider`, `MockAivyAiModerationProvider`
- VNeID, CSDL dân cư, CCCD chip extraction, face matching, business registry, payment, banking, PSP, logistics, and real blockchain integrations are reserved behind adapters for later phases.
