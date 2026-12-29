# IVS Trust Platform

Backend monorepo for IVS Trust Platform. The first implementation scope is QRVerified Core: QR lifecycle, HMAC-secured QR tokens, product hashing, public verification, scan logging, audit logging, and mock blockchain anchoring.

## Investigate a repeated scan

A shopper may scan the same label twice. The [counter tests](apps/api/src/modules/scan/anti-clone-scan-counter.service.spec.ts) and [frequency tests](apps/api/src/modules/scan/scan-frequency-anomaly.service.spec.ts) separate the number of scans from how quickly they occur. Treat an unusual pattern as a reason to review the record before drawing a conclusion about the product.

## Stack

- NestJS REST API
- TypeScript
- PostgreSQL
- Prisma
- Redis and BullMQ
- npm workspaces

## Workspace

- `apps/api`: NestJS public/admin API
- `apps/worker`: background worker shell for BullMQ jobs
- `packages/qr-core`: QR domain logic, lifecycle, signing, verification, mock anchoring adapter
- `packages/audit-core`: append-only audit abstraction
- `packages/auth-core`: initial auth domain placeholder
- `packages/shared-types`: shared enums and public DTOs
- `packages/common`: common utility helpers
- `prisma`: database schema
- `docs`: architecture and contracts

## Local Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and replace placeholder values outside source control.
3. Start PostgreSQL and Redis with `docker compose up postgres redis`.
4. Generate Prisma client with `npm run prisma:generate`.
5. Run tests with `npm test`.
6. Build with `npm run build`.

## Security Baseline

- HMAC secrets are read only from environment variables.
- QR payloads contain versioned public data only.
- Public verification always validates server-side state and HMAC signature.
- Service account JSON and private key files are ignored by git.
- Audit logs are exposed through append-only application services.
