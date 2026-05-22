# Architecture

## Scope

This repository starts with QRVerified Core and prepares the backend for broader IVS Trust Platform modules. The current implementation intentionally excludes real blockchain, Firebase, VNeID, banking, PSP, and logistics integrations.

## Runtime Components

- `apps/api`: NestJS REST API. Public verification is exposed at `GET /v1/verify/:code`.
- `apps/worker`: BullMQ worker shell. The first queue is reserved for future QR anchoring jobs.
- PostgreSQL: system of record through Prisma.
- Redis: rate limiting and queue backend.

## Domain Packages

- `packages/qr-core`: QR lifecycle, product hash, HMAC signing/verification, QR service, repository contracts, mock blockchain anchoring.
- `packages/audit-core`: append-only audit logging interface.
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

## Adapter Boundaries

The first implementation includes only interfaces and mocks for external capabilities. Real providers must be added behind adapters so QR Core remains testable and deterministic.

- Blockchain anchoring: `BlockchainAnchoringAdapter`, `MockBlockchainAnchoringAdapter`
- Identity/KYC, payment, banking, logistics: reserved module boundaries only
