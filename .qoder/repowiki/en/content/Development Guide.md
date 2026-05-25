# Development Guide

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [tsconfig.base.json](file://tsconfig.base.json)
- [.eslintrc.cjs](file://.eslintrc.cjs)
- [jest.config.cjs](file://jest.config.cjs)
- [docker-compose.yml](file://docker-compose.yml)
- [README.md](file://README.md)
- [apps/api/package.json](file://apps/api/package.json)
- [apps/api/tsconfig.json](file://apps/api/tsconfig.json)
- [apps/api/src/main.ts](file://apps/api/src/main.ts)
- [apps/api/src/modules/qr-core/verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [apps/api/src/modules/qr-core/qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [apps/api/test/public-verify.e2e-spec.ts](file://apps/api/test/public-verify.e2e-spec.ts)
- [apps/api/test/auth-rbac.spec.ts](file://apps/api/test/auth-rbac.spec.ts)
- [packages/qr-core/src/index.ts](file://packages/qr-core/src/index.ts)
- [packages/audit-core/src/index.ts](file://packages/audit-core/src/index.ts)
- [prisma/schema.prisma](file://prisma/schema.prisma)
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
9. [Contribution Workflow](#contribution-workflow)
10. [Conclusion](#conclusion)

## Introduction
This guide provides a comprehensive development workflow for contributing to the IVS Trust Platform. It covers environment setup, coding standards, testing strategies, CI/CD considerations, and contribution practices. The platform is a NestJS-based monorepo with TypeScript, PostgreSQL, Prisma, Redis/BullMQ, and npm workspaces. It implements QR lifecycle management, HMAC-secured tokens, public verification, scan logging, audit logging, and mock blockchain anchoring.

## Project Structure
The repository follows a monorepo layout with:
- apps/api: NestJS REST API application
- apps/worker: Background worker for BullMQ jobs
- packages/*: Shared libraries (qr-core, audit-core, auth-core, shared-types, common)
- prisma: Database schema and migrations
- docs: Architecture and API contract documentation

```mermaid
graph TB
subgraph "Apps"
API["apps/api"]
Worker["apps/worker"]
end
subgraph "Packages"
QRCore["@ivs/qr-core"]
AuditCore["@ivs/audit-core"]
AuthCore["@ivs/auth-core"]
SharedTypes["@ivs/shared-types"]
Common["@ivs/common"]
end
subgraph "Infrastructure"
Prisma["prisma/schema.prisma"]
Postgres["PostgreSQL"]
Redis["Redis"]
end
API --> QRCore
API --> AuditCore
API --> AuthCore
API --> SharedTypes
API --> Common
API --> Prisma
API --> Postgres
API --> Redis
Worker --> QRCore
Worker --> SharedTypes
Worker --> Prisma
Worker --> Redis
```

**Diagram sources**
- [apps/api/src/modules/qr-core/qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [apps/api/src/main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [prisma/schema.prisma:1-120](file://prisma/schema.prisma#L1-L120)

**Section sources**
- [README.md:14-24](file://README.md#L14-L24)
- [package.json:6-9](file://package.json#L6-L9)

## Core Components
- NestJS API Application: Entry point initializes CORS, listens on configured port, and loads AppModule.
- QR Core Module: Provides QR lifecycle, HMAC key management, rate limiting, and repositories. Supports in-memory or Prisma-backed persistence via environment flags.
- Audit Core: Defines audit logging interfaces and in-memory implementations for testing.
- Shared Types: Public DTOs and enums used across modules.
- Worker: Background job runner for BullMQ tasks.

Key configuration highlights:
- TypeScript base configuration enforces strictness and emits declarations.
- ESLint with TypeScript plugin and Prettier integration.
- Jest configuration supports spec and e2e tests with moduleNameMapper for workspace packages.
- Docker Compose provisions PostgreSQL, Redis, and API/Worker services with environment variables.

**Section sources**
- [apps/api/src/main.ts:5-28](file://apps/api/src/main.ts#L5-L28)
- [apps/api/src/modules/qr-core/qr-core.module.ts:19-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L53)
- [packages/audit-core/src/index.ts:20-104](file://packages/audit-core/src/index.ts#L20-L104)
- [tsconfig.base.json:2-16](file://tsconfig.base.json#L2-L16)
- [.eslintrc.cjs:1-15](file://.eslintrc.cjs#L1-L15)
- [jest.config.cjs:1-22](file://jest.config.cjs#L1-L22)
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)

## Architecture Overview
The API exposes public verification endpoints and admin/moderation endpoints. QR verification integrates rate limiting, anti-clone scanning, and scan logging. Audit logs are persisted via an append-only logger abstraction. The worker consumes background jobs.

```mermaid
graph TB
Client["Client"]
VerifyCtrl["VerifyController<br/>GET /v1/verify/:publicCode"]
RateLimit["VerifyRateLimitGuard"]
QrCoreSvc["QrCoreService"]
AntiClone["AntiCloneScanCounterService"]
ScanSvc["ScanService"]
Repo["QR Repository (Prisma/InMemory)"]
Audit["AuditLogger (Prisma/InMemory)"]
Client --> VerifyCtrl
VerifyCtrl --> RateLimit
VerifyCtrl --> QrCoreSvc
VerifyCtrl --> AntiClone
VerifyCtrl --> ScanSvc
QrCoreSvc --> Repo
QrCoreSvc --> Audit
ScanSvc --> Audit
```

**Diagram sources**
- [apps/api/src/modules/qr-core/verify.controller.ts:13-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L89)
- [apps/api/src/modules/qr-core/qr-core.module.ts:19-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L53)

## Detailed Component Analysis

### Public Verification Flow
The verify endpoint performs:
- Rate limiting
- Signature and state validation
- Anti-clone scan frequency checks
- Risk event recording
- Scan log creation
- Audit trail updates

```mermaid
sequenceDiagram
participant C as "Client"
participant VC as "VerifyController"
participant RL as "VerifyRateLimitGuard"
participant QRS as "QrCoreService"
participant ASC as "AntiCloneScanCounterService"
participant SS as "ScanService"
participant REP as "QR Repository"
participant AUD as "AuditLogger"
C->>VC : GET /v1/verify/ : publicCode
VC->>RL : apply rate limit
RL-->>VC : allowed/denied
VC->>QRS : verifyQrCodeDetailed(publicCode)
QRS->>REP : load QR state
REP-->>QRS : QR record
QRS-->>VC : verification result
VC->>ASC : recordScan(publicCode, qrCodeId)
ASC-->>VC : exceeded/lockAcquired
VC->>QRS : markSuspect(...) if exceeded
QRS->>AUD : append QR_STATUS_CHANGED
VC->>SS : recordVerifyScan(...)
SS->>AUD : append SCAN_LOGGED
VC-->>C : PublicVerifyResponse
```

**Diagram sources**
- [apps/api/src/modules/qr-core/verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [apps/api/src/modules/qr-core/qr-core.module.ts:25-48](file://apps/api/src/modules/qr-core/qr-core.module.ts#L25-L48)

**Section sources**
- [apps/api/src/modules/qr-core/verify.controller.ts:13-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L89)
- [apps/api/src/modules/qr-core/qr-core.module.ts:19-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L53)

### Testing Framework
- Unit tests: Validate guards, request context helpers, and RBAC logic.
- End-to-end tests: Exercise public verification scenarios, including suspicious scan detection, status transitions, and audit logs.
- Test configuration:
  - Jest runs in band, transforms TS with ts-jest, and maps workspace packages.
  - E2E tests override providers and repositories for deterministic behavior.
  - Environment flags enable in-memory repositories and disable rate limits during tests.

```mermaid
flowchart TD
Start(["Run Tests"]) --> Jest["Jest Runner"]
Jest --> Spec["Unit Tests (*.spec.ts)"]
Jest --> E2E["E2E Tests (*.e2e-spec.ts)"]
Spec --> Results["Coverage & Reports"]
E2E --> Results
Results --> End(["Done"])
```

**Diagram sources**
- [jest.config.cjs:1-22](file://jest.config.cjs#L1-L22)
- [apps/api/test/public-verify.e2e-spec.ts:19-47](file://apps/api/test/public-verify.e2e-spec.ts#L19-L47)
- [apps/api/test/auth-rbac.spec.ts:105-159](file://apps/api/test/auth-rbac.spec.ts#L105-L159)

**Section sources**
- [jest.config.cjs:1-22](file://jest.config.cjs#L1-L22)
- [apps/api/test/public-verify.e2e-spec.ts:11-47](file://apps/api/test/public-verify.e2e-spec.ts#L11-L47)
- [apps/api/test/auth-rbac.spec.ts:47-103](file://apps/api/test/auth-rbac.spec.ts#L47-L103)

### Coding Standards and Linting
- TypeScript strict mode is enabled globally.
- ESLint extends recommended rules, TypeScript plugin, and Prettier.
- No-explicit-any is disabled to allow pragmatic typing in specific contexts.
- Ignore patterns exclude distribution, coverage, node_modules, declaration files, and Jest config.

**Section sources**
- [tsconfig.base.json:9-12](file://tsconfig.base.json#L9-L12)
- [.eslintrc.cjs:8-14](file://.eslintrc.cjs#L8-L14)

### Project Structure Conventions
- NestJS modules organized per domain (qr-core, scan, moderation, products, etc.).
- Shared packages exported via workspace aliases for clean imports.
- Root scripts orchestrate building, linting, testing, Prisma generation/migrations, and local starts.

**Section sources**
- [apps/api/src/modules/qr-core/qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [jest.config.cjs:13-19](file://jest.config.cjs#L13-L19)
- [package.json:10-24](file://package.json#L10-L24)

## Dependency Analysis
- NestJS core and platform-express provide the runtime.
- Prisma client and BullMQ power data access and background jobs.
- Redis and ioredis integrate with rate limiting and anti-clone counters.
- Firebase Admin enables identity integrations.
- Workspace packages decouple QR logic, audit, auth, and shared types.

```mermaid
graph LR
API["@ivs/api"] --> Common["@ivs/common"]
API --> Shared["@ivs/shared-types"]
API --> QR["@ivs/qr-core"]
API --> Audit["@ivs/audit-core"]
API --> Auth["@ivs/auth-core"]
API --> Prisma["@prisma/client"]
API --> BullMQ["bullmq"]
API --> Redis["ioredis"]
Worker["@ivs/worker"] --> QR
Worker --> Shared
Worker --> Prisma
Worker --> Redis
```

**Diagram sources**
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:12-15](file://apps/worker/package.json#L12-L15)

**Section sources**
- [package.json:28-39](file://package.json#L28-L39)
- [apps/api/package.json:12-18](file://apps/api/package.json#L12-L18)
- [apps/worker/package.json:12-15](file://apps/worker/package.json#L12-L15)

## Performance Considerations
- Use rate limiting guards to prevent abuse on verification endpoints.
- Prefer in-memory repositories only for testing; use Prisma in production for scalability.
- Monitor Redis keys for anti-clone windows and adjust window sizes and thresholds.
- Keep audit logs append-only to maintain performance and immutability.
- Use BullMQ queues for background tasks to avoid blocking the API.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common development issues and resolutions:
- Database connectivity failures: Ensure PostgreSQL is healthy and reachable via Docker Compose.
- Redis connectivity failures: Confirm Redis is healthy and environment variables are set.
- Prisma client errors: Re-generate Prisma client after schema changes.
- CORS issues: Verify FRONTEND_ORIGINS environment variable and comma-separated origins.
- E2E test flakiness: Disable rate limits and use in-memory repositories via environment flags.
- Type errors: Align TypeScript strictness and ensure workspace package exports are correct.

**Section sources**
- [docker-compose.yml:12-16](file://docker-compose.yml#L12-L16)
- [docker-compose.yml:22-26](file://docker-compose.yml#L22-L26)
- [package.json:14-18](file://package.json#L14-L18)
- [apps/api/src/main.ts:7-14](file://apps/api/src/main.ts#L7-L14)
- [apps/api/test/public-verify.e2e-spec.ts:20-28](file://apps/api/test/public-verify.e2e-spec.ts#L20-L28)

## Contribution Workflow
- Fork and branch: Create feature branches from the default branch.
- Environment setup:
  - Install dependencies with npm install.
  - Start PostgreSQL and Redis with Docker Compose.
  - Generate Prisma client and run tests.
- Coding standards:
  - Follow ESLint/Prettier rules; resolve warnings before committing.
  - Maintain strict TypeScript settings.
- Testing:
  - Add unit tests for guards and services.
  - Add E2E tests for API flows; use in-memory overrides for determinism.
- Commit and PR:
  - Keep commits small and focused.
  - Reference related issues and include test coverage.
  - Ensure builds and tests pass locally before opening a pull request.
- Review and merge:
  - Request reviews from maintainers.
  - Address feedback promptly.
  - Merge via squash or rebase to keep history clean.

**Section sources**
- [README.md:26-34](file://README.md#L26-L34)
- [.eslintrc.cjs:8-14](file://.eslintrc.cjs#L8-L14)
- [jest.config.cjs:1-22](file://jest.config.cjs#L1-L22)

## CI/CD Pipeline and Release Procedures
- CI should run:
  - Linting with ESLint
  - Unit and E2E tests with Jest
  - Prisma migrations in CI environments
- CD should:
  - Build Docker images for API and Worker
  - Deploy to staging for smoke tests
  - Promote to production after approvals
- Releases:
  - Tag releases and publish container images
  - Update changelogs and notify stakeholders

[No sources needed since this section provides general guidance]

## Adding New Features and Maintaining Backward Compatibility
- Feature scope:
  - Define clear boundaries; leverage existing packages (qr-core, audit-core).
  - Respect public DTOs and enums in shared-types.
- Backward compatibility:
  - Avoid breaking changes to public APIs.
  - Introduce new endpoints or optional fields.
  - Maintain Prisma schema migrations for data changes.
- Security baseline:
  - Secrets loaded from environment variables.
  - Public verification validates signatures and server-side state.
  - Audit logs are append-only.

**Section sources**
- [packages/qr-core/src/index.ts:1-7](file://packages/qr-core/src/index.ts#L1-L7)
- [packages/audit-core/src/index.ts:20-30](file://packages/audit-core/src/index.ts#L20-L30)
- [README.md:35-42](file://README.md#L35-L42)

## Debugging Techniques and Best Practices
- Enable verbose logging in development mode.
- Use in-memory repositories for isolated debugging.
- Inspect scan logs and risk events for anomaly detection.
- Profile Redis operations and Prisma queries.
- Validate HMAC keys and algorithm configuration.

**Section sources**
- [apps/api/test/public-verify.e2e-spec.ts:20-28](file://apps/api/test/public-verify.e2e-spec.ts#L20-L28)
- [apps/api/src/modules/qr-core/qr-core.module.ts:30-34](file://apps/api/src/modules/qr-core/qr-core.module.ts#L30-L34)

## Templates for Common Development Tasks
- Add a new domain module:
  - Create a new NestJS module under apps/api/src/modules/<domain>.
  - Export providers and inject via tokens similar to qr-core.module.ts.
  - Add guards and interceptors as needed.
- Add a new API endpoint:
  - Create a controller method under an existing module.
  - Apply guards (e.g., rate limit, role-based).
  - Use shared DTOs from shared-types.
- Write a unit test:
  - Place *.spec.ts beside the tested module.
  - Use Nest TestingModule and override providers if needed.
- Write an E2E test:
  - Place *.e2e-spec.ts under apps/api/test.
  - Initialize AppModule, override providers, and assert outcomes.
- Update Prisma schema:
  - Modify prisma/schema.prisma.
  - Run prisma migrate dev and update seed/bootstraps as needed.

**Section sources**
- [apps/api/src/modules/qr-core/qr-core.module.ts:19-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L53)
- [apps/api/src/modules/qr-core/verify.controller.ts:13-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L20)
- [apps/api/test/public-verify.e2e-spec.ts:30-43](file://apps/api/test/public-verify.e2e-spec.ts#L30-L43)
- [prisma/schema.prisma:1-120](file://prisma/schema.prisma#L1-L120)

## Conclusion
This guide consolidates environment setup, coding standards, testing strategies, and contribution practices for the IVS Trust Platform. By following the outlined workflows and leveraging the provided templates, contributors can efficiently implement features while maintaining quality, security, and backward compatibility.