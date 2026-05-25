# Getting Started

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [docker-compose.yml](file://docker-compose.yml)
- [tsconfig.base.json](file://tsconfig.base.json)
- [jest.config.cjs](file://jest.config.cjs)
- [prisma/schema.prisma](file://prisma/schema.prisma)
- [apps/api/src/app.module.ts](file://apps/api/src/app.module.ts)
- [apps/api/src/main.ts](file://apps/api/src/main.ts)
- [apps/api/package.json](file://apps/api/package.json)
- [apps/worker/package.json](file://apps/worker/package.json)
- [packages/qr-core/package.json](file://packages/qr-core/package.json)
- [packages/audit-core/package.json](file://packages/audit-core/package.json)
- [apps/api/test/public-verify.e2e-spec.ts](file://apps/api/test/public-verify.e2e-spec.ts)
- [apps/api/test/auth-rbac.spec.ts](file://apps/api/test/auth-rbac.spec.ts)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)
10. [Appendices](#appendices)

## Introduction
The IVS Trust Platform is a backend monorepo implementing a QR-based authenticity verification system. It focuses on secure public verification of QR tokens, QR lifecycle management, audit logging, moderation, KYC, printing workflows, and fraud detection. The platform uses NestJS for the REST API, TypeScript for type safety, PostgreSQL for persistence, Prisma for database operations, Redis and BullMQ for background processing, and npm workspaces for monorepo management.

Key goals:
- Provide a robust, auditable QR verification pipeline
- Enforce HMAC-secured tokens and server-side validation
- Support scalable background jobs via a dedicated worker
- Offer modular packages for QR logic, audit, auth, shared types, and common utilities

Security baseline highlights:
- HMAC secrets are read-only from environment variables
- QR payloads contain versioned public data only
- Public verification validates server-side state and HMAC signatures
- Service account keys are excluded from source control
- Audit logs are exposed through append-only application services

**Section sources**
- [README.md:1-42](file://README.md#L1-L42)

## Project Structure
The repository is organized as a monorepo with npm workspaces:
- apps/api: Public/admin REST API built with NestJS
- apps/worker: Background worker for BullMQ jobs
- packages/qr-core: QR domain logic, lifecycle, signing, verification, mock anchoring adapter
- packages/audit-core: Append-only audit abstraction
- packages/auth-core: Initial auth domain placeholder
- packages/shared-types: Shared enums and public DTOs
- packages/common: Common utility helpers
- prisma: Database schema and migrations
- docs: Architecture and integration guides

Workspace organization and scripts are defined at the root level, enabling cross-package builds, linting, testing, Prisma operations, and development servers.

```mermaid
graph TB
subgraph "Root"
PKG["package.json<br/>workspaces, scripts"]
TS["tsconfig.base.json"]
DC["docker-compose.yml"]
PRISMA["prisma/schema.prisma"]
end
subgraph "Apps"
API["apps/api<br/>NestJS API"]
WORKER["apps/worker<br/>BullMQ Worker"]
end
subgraph "Packages"
QRCORE["@ivs/qr-core"]
AUDIT["@ivs/audit-core"]
AUTH["@ivs/auth-core"]
SHAREDTYPES["@ivs/shared-types"]
COMMON["@ivs/common"]
end
PKG --> API
PKG --> WORKER
PKG --> QRCORE
PKG --> AUDIT
PKG --> AUTH
PKG --> SHAREDTYPES
PKG --> COMMON
API --> QRCORE
API --> AUDIT
API --> AUTH
API --> SHAREDTYPES
API --> COMMON
WORKER --> QRCORE
WORKER --> SHAREDTYPES
PRISMA --> API
DC --> API
DC --> WORKER
```

**Diagram sources**
- [package.json:6-24](file://package.json#L6-L24)
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:12-15](file://apps/worker/package.json#L12-L15)
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [prisma/schema.prisma:1-8](file://prisma/schema.prisma#L1-L8)
- [docker-compose.yml:28-78](file://docker-compose.yml#L28-L78)

**Section sources**
- [README.md:14-24](file://README.md#L14-L24)
- [package.json:6-24](file://package.json#L6-L24)

## Core Components
- NestJS API (apps/api): Central entrypoint exposing REST endpoints for QR verification, admin dashboards, moderation, KYC, printing, audit, orders, and webhooks. It composes multiple feature modules and integrates Prisma for persistence.
- Worker (apps/worker): Dedicated BullMQ worker for background tasks.
- qr-core (packages/qr-core): Core QR lifecycle, signing, verification, rate limiting, and mock anchoring adapter.
- audit-core (packages/audit-core): Append-only audit logging abstraction.
- auth-core (packages/auth-core): Placeholder for authentication domain.
- shared-types (packages/shared-types): Shared enums and public DTOs.
- common (packages/common): Common utilities used across modules.
- Prisma schema (prisma/schema.prisma): Defines entities, enums, indexes, and relations for the trust platform domain.

Practical entry points:
- API bootstrap initializes CORS based on configured origins and listens on the configured port.
- Root package.json orchestrates builds, tests, Prisma commands, and development scripts.

**Section sources**
- [apps/api/src/app.module.ts:21-42](file://apps/api/src/app.module.ts#L21-L42)
- [apps/api/src/main.ts:5-27](file://apps/api/src/main.ts#L5-L27)
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:7-11](file://apps/worker/package.json#L7-L11)
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [prisma/schema.prisma:10-800](file://prisma/schema.prisma#L10-L800)
- [package.json:10-24](file://package.json#L10-L24)

## Architecture Overview
High-level runtime architecture:
- API service exposes endpoints for public verification, admin operations, and webhooks
- Worker consumes background jobs for asynchronous tasks
- PostgreSQL stores all domain entities and audit trails
- Redis and BullMQ handle rate limiting, anti-clone scanning, and background job queues
- Prisma generates strongly-typed database client and manages migrations

```mermaid
graph TB
CLIENT["Client Apps<br/>Mobile/Web"]
API["API Service<br/>NestJS"]
WORKER["Worker Service<br/>BullMQ"]
REDIS["Redis"]
DB["PostgreSQL"]
PRISMA["Prisma Client"]
CLIENT --> API
API --> PRISMA
PRISMA --> DB
API --> REDIS
WORKER --> REDIS
WORKER --> PRISMA
PRISMA --> DB
```

**Diagram sources**
- [docker-compose.yml:18-78](file://docker-compose.yml#L18-L78)
- [prisma/schema.prisma:1-8](file://prisma/schema.prisma#L1-L8)
- [apps/api/src/main.ts:5-27](file://apps/api/src/main.ts#L5-L27)

## Detailed Component Analysis

### API Application
The API application composes multiple feature modules and integrates Prisma. It reads global configuration, sets CORS based on environment-provided origins, and starts the NestJS server.

```mermaid
sequenceDiagram
participant Bootstrap as "main.ts"
participant Nest as "NestFactory"
participant App as "AppModule"
participant Config as "ConfigModule"
participant Prisma as "PrismaModule"
participant Modules as "Feature Modules"
Bootstrap->>Nest : create(AppModule)
Nest->>Config : forRoot({ isGlobal : true })
Nest->>Prisma : initialize
Nest->>Modules : import modules (Auth, Health, Users, Sellers,<br/>Products, Moderation, QrCore, QrPrinting,<br/>Compliance, Scan, Fraud, AuditLog, Orders, Escrow, Webhook, Admin)
Bootstrap->>Bootstrap : enableCors(origin list)
Bootstrap->>Nest : listen(PORT)
```

**Diagram sources**
- [apps/api/src/main.ts:5-27](file://apps/api/src/main.ts#L5-L27)
- [apps/api/src/app.module.ts:21-42](file://apps/api/src/app.module.ts#L21-L42)

**Section sources**
- [apps/api/src/main.ts:5-27](file://apps/api/src/main.ts#L5-L27)
- [apps/api/src/app.module.ts:21-42](file://apps/api/src/app.module.ts#L21-L42)

### Worker Application
The worker application is a minimal NestJS bootstrap intended to host BullMQ consumers. It reuses QR core and shared types for background tasks.

```mermaid
flowchart TD
Start(["Worker Entry"]) --> LoadEnv["Load Environment Variables"]
LoadEnv --> InitPrisma["Initialize Prisma Client"]
InitPrisma --> ConnectRedis["Connect to Redis"]
ConnectRedis --> RegisterQueues["Register BullMQ Queues"]
RegisterQueues --> ConsumeJobs["Consume Jobs"]
ConsumeJobs --> Process["Process Job Payloads"]
Process --> Complete(["Idle/Loop"])
```

**Diagram sources**
- [apps/worker/package.json:7-11](file://apps/worker/package.json#L7-L11)
- [docker-compose.yml:60-78](file://docker-compose.yml#L60-L78)

**Section sources**
- [apps/worker/package.json:7-11](file://apps/worker/package.json#L7-L11)
- [docker-compose.yml:60-78](file://docker-compose.yml#L60-L78)

### QR Core Package
The qr-core package encapsulates QR lifecycle, signing, verification, rate limiting, and mock anchoring. It depends on audit-core, common, and shared-types.

```mermaid
classDiagram
class QrCorePackage {
+qr lifecycle
+signing
+verification
+rate limiting
+mock anchoring
}
class AuditCore
class Common
class SharedTypes
QrCorePackage --> AuditCore : "uses"
QrCorePackage --> Common : "uses"
QrCorePackage --> SharedTypes : "uses"
```

**Diagram sources**
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)

**Section sources**
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)

### Testing and E2E Workflows
The project uses Jest with ts-jest and a base tsconfig. Tests include:
- Public verification scenarios validating GENUINE, INVALID, VOIDED, and EXPIRED outcomes
- RBAC and admin guard behavior enforcing roles and preventing header spoofing

```mermaid
sequenceDiagram
participant Test as "public-verify.e2e-spec.ts"
participant App as "Nest App"
participant QrCore as "QrCoreService"
participant Repo as "InMemoryQrRepository"
participant Audit as "AuditLogger"
Test->>Test : set env (HMAC keys, limits, in-memory repos)
Test->>App : Test.createTestingModule({ AppModule })
App->>QrCore : inject QR core service
App->>Repo : inject in-memory QR repo
App->>Audit : inject audit logger
Test->>QrCore : create activated QR code
Test->>App : GET /v1/verify/{publicCode}
App-->>Test : response { result, productSummary, sellerSummary }
Test->>Audit : assert QR_STATUS_CHANGED logs
```

**Diagram sources**
- [apps/api/test/public-verify.e2e-spec.ts:19-47](file://apps/api/test/public-verify.e2e-spec.ts#L19-L47)
- [apps/api/test/public-verify.e2e-spec.ts:49-69](file://apps/api/test/public-verify.e2e-spec.ts#L49-L69)
- [apps/api/test/public-verify.e2e-spec.ts:120-138](file://apps/api/test/public-verify.e2e-spec.ts#L120-L138)

**Section sources**
- [jest.config.cjs:1-22](file://jest.config.cjs#L1-L22)
- [apps/api/test/public-verify.e2e-spec.ts:19-47](file://apps/api/test/public-verify.e2e-spec.ts#L19-L47)
- [apps/api/test/public-verify.e2e-spec.ts:49-69](file://apps/api/test/public-verify.e2e-spec.ts#L49-L69)
- [apps/api/test/public-verify.e2e-spec.ts:120-138](file://apps/api/test/public-verify.e2e-spec.ts#L120-L138)
- [apps/api/test/auth-rbac.spec.ts:47-103](file://apps/api/test/auth-rbac.spec.ts#L47-L103)
- [apps/api/test/auth-rbac.spec.ts:105-159](file://apps/api/test/auth-rbac.spec.ts#L105-L159)

## Dependency Analysis
Runtime and build-time dependencies:
- NestJS core and platform-express for API framework
- Prisma client for database access
- BullMQ and ioredis for background jobs and rate limiting
- Firebase Admin for identity integrations
- TypeScript compiler and ts-jest for builds and tests

Development and tooling:
- ESLint and Prettier for code quality
- Jest for unit and integration tests
- Prisma CLI for schema and migrations
- tsconfig.base.json defines strict compiler options

```mermaid
graph LR
API["@ivs/api"] --> NEST["@nestjs/*"]
API --> PRISMA["@prisma/client"]
API --> BULLMQ["bullmq"]
API --> REDIS["ioredis"]
API --> FIREBASE["firebase-admin"]
API --> QR["@ivs/qr-core"]
API --> AUDIT["@ivs/audit-core"]
API --> AUTH["@ivs/auth-core"]
API --> COMMON["@ivs/common"]
API --> TYPES["@ivs/shared-types"]
WORKER["@ivs/worker"] --> QR
WORKER --> TYPES
ROOT["Root package.json"] --> API
ROOT --> WORKER
ROOT --> PKG_QR["@ivs/qr-core"]
ROOT --> PKG_AUDIT["@ivs/audit-core"]
ROOT --> PKG_AUTH["@ivs/auth-core"]
ROOT --> PKG_COMMON["@ivs/common"]
ROOT --> PKG_TYPES["@ivs/shared-types"]
```

**Diagram sources**
- [package.json:28-57](file://package.json#L28-L57)
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:12-15](file://apps/worker/package.json#L12-L15)
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)

**Section sources**
- [package.json:28-57](file://package.json#L28-L57)
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:12-15](file://apps/worker/package.json#L12-L15)
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)

## Performance Considerations
- Use Redis for rate limiting and anti-clone counters to avoid database contention during verification spikes
- Offload heavy tasks to the worker using BullMQ queues
- Keep Prisma queries efficient with proper indexing and minimal selects
- Enable connection pooling and tune Redis/PostgreSQL parameters for production loads
- Monitor audit log writes and consider batching append-only events

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common setup and runtime issues:
- Database connectivity failures: Verify PostgreSQL container health and DATABASE_URL
- Redis connectivity failures: Confirm Redis container health and REDIS_URL
- CORS errors: Ensure FRONTEND_ORIGINS matches client origins
- HMAC verification failures: Validate QR_HMAC_KEYS and QR_HMAC_ACTIVE_KID
- Migration errors: Run Prisma migrations and ensure schema alignment
- Test failures: Review Jest configuration and environment overrides for tests

Operational checks:
- Confirm containers are healthy using docker-compose healthchecks
- Inspect Prisma client generation and migrations
- Validate role guards and admin headers in tests

**Section sources**
- [docker-compose.yml:12-26](file://docker-compose.yml#L12-L26)
- [docker-compose.yml:52-56](file://docker-compose.yml#L52-L56)
- [docker-compose.yml:73-77](file://docker-compose.yml#L73-L77)
- [apps/api/test/auth-rbac.spec.ts:161-200](file://apps/api/test/auth-rbac.spec.ts#L161-L200)

## Conclusion
This guide introduced the IVS Trust Platform’s purpose, monorepo structure, and local setup. You now have the essentials to run the API and worker, configure databases and Redis, generate Prisma clients, run tests, and explore the platform’s modules. Proceed to the appendices for step-by-step setup and initial operations.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### A. Prerequisites and System Requirements
- Operating system: Windows, macOS, or Linux
- Node.js version: >= 22 (as defined by engines)
- Docker and Docker Compose for local services
- Git for cloning and version control

**Section sources**
- [package.json:25-27](file://package.json#L25-L27)

### B. Step-by-Step Local Setup
1. Install dependencies
   - Run dependency installation at the repository root to set up workspaces and binaries.

2. Configure environment variables
   - Copy the example environment file to .env and replace placeholders with real values. Ensure secrets are not committed.

3. Start supporting services
   - Bring up PostgreSQL and Redis using Docker Compose.

4. Generate Prisma client
   - Run the Prisma generate script to scaffold the database client.

5. Run tests
   - Execute the Jest test suite to validate the setup.

6. Build the project
   - Build all workspaces in the correct order.

7. Start the API and Worker
   - Use development or production start scripts for the API and Worker.

**Section sources**
- [README.md:26-34](file://README.md#L26-L34)
- [package.json:10-24](file://package.json#L10-L24)
- [docker-compose.yml:28-78](file://docker-compose.yml#L28-L78)

### C. Initial Project Exploration
- Explore the API module composition to understand feature modules and their responsibilities
- Review the Prisma schema to grasp domain entities and relationships
- Examine test suites for typical workflows (verification, RBAC, and migrations)
- Inspect the base TypeScript configuration for compiler options

**Section sources**
- [apps/api/src/app.module.ts:21-42](file://apps/api/src/app.module.ts#L21-L42)
- [prisma/schema.prisma:10-800](file://prisma/schema.prisma#L10-L800)
- [apps/api/test/public-verify.e2e-spec.ts:19-47](file://apps/api/test/public-verify.e2e-spec.ts#L19-L47)
- [tsconfig.base.json:1-18](file://tsconfig.base.json#L1-L18)

### D. Practical Examples and Development Workflows
- Public verification
  - Trigger verification requests against the API and observe outcomes (GENUINE, INVALID, VOIDED, EXPIRED)
  - Validate that suspicious scanning patterns mark QRs as SUSPECT and produce audit logs

- Admin and RBAC
  - Exercise admin guards and role enforcement to ensure only ADMIN/OWNER roles can access protected endpoints
  - Verify that header spoofing is blocked in production mode

- Background jobs
  - Start the worker and enqueue jobs to process asynchronous tasks

**Section sources**
- [apps/api/test/public-verify.e2e-spec.ts:49-69](file://apps/api/test/public-verify.e2e-spec.ts#L49-L69)
- [apps/api/test/public-verify.e2e-spec.ts:120-138](file://apps/api/test/public-verify.e2e-spec.ts#L120-L138)
- [apps/api/test/auth-rbac.spec.ts:47-103](file://apps/api/test/auth-rbac.spec.ts#L47-L103)
- [apps/api/test/auth-rbac.spec.ts:105-159](file://apps/api/test/auth-rbac.spec.ts#L105-L159)