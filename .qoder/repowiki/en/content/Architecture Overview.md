# Architecture Overview

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [package.json](file://package.json)
- [docker-compose.yml](file://docker-compose.yml)
- [apps/api/src/app.module.ts](file://apps/api/src/app.module.ts)
- [apps/api/src/modules/qr-core/qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [apps/api/src/modules/qr-core/qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [apps/api/src/modules/scan/scan.module.ts](file://apps/api/src/modules/scan/scan.module.ts)
- [apps/api/src/modules/products/products.module.ts](file://apps/api/src/modules/products/products.module.ts)
- [apps/api/src/modules/sellers/sellers.module.ts](file://apps/api/src/modules/sellers/sellers.module.ts)
- [apps/api/src/infrastructure/prisma/prisma.module.ts](file://apps/api/src/infrastructure/prisma/prisma.module.ts)
- [apps/worker/src/main.ts](file://apps/worker/src/main.ts)
- [packages/qr-core/package.json](file://packages/qr-core/package.json)
- [packages/audit-core/package.json](file://packages/audit-core/package.json)
- [packages/auth-core/package.json](file://packages/auth-core/package.json)
- [packages/shared-types/package.json](file://packages/shared-types/package.json)
- [packages/common/package.json](file://packages/common/package.json)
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

## Introduction
This document describes the architecture of the IVS Trust Platform monorepo. The platform is implemented as a NestJS-based backend with a domain-driven design (DDD) approach. It separates concerns between a public-facing API application and a background worker application, while reusing shared packages across domains. The system emphasizes clean architecture, dependency injection, and well-defined interfaces to enable scalability, maintainability, and clear system boundaries.

## Project Structure
The repository follows a classic monorepo layout with npm workspaces:
- apps: Executable applications (NestJS API and background worker)
- packages: Shared libraries consumed by applications and modules
- prisma: Database schema and migrations
- docs: Architectural and operational documentation

High-level structure and roles:
- apps/api: Public/admin REST API built with NestJS, hosting domain modules and infrastructure
- apps/worker: Minimal background worker shell using BullMQ for queue processing
- packages/qr-core: QR domain logic, lifecycle, signing, verification, and mock anchoring
- packages/audit-core: Append-only audit abstraction
- packages/auth-core: Authentication domain placeholder
- packages/shared-types: Shared enums and public DTOs
- packages/common: Common utility helpers
- prisma: Database schema and migrations
- docker-compose.yml: Local development stack for Postgres, Redis, API, and Worker

```mermaid
graph TB
subgraph "Apps"
API["apps/api<br/>NestJS API"]
WORKER["apps/worker<br/>BullMQ Worker"]
end
subgraph "Packages"
QRCORE["@ivs/qr-core"]
AUDITCORE["@ivs/audit-core"]
AUTHCORE["@ivs/auth-core"]
SHAREDTYPES["@ivs/shared-types"]
COMMON["@ivs/common"]
end
subgraph "Infrastructure"
POSTGRES["PostgreSQL"]
REDIS["Redis"]
end
API --> QRCORE
API --> AUDITCORE
API --> AUTHCORE
API --> SHAREDTYPES
API --> COMMON
API --> POSTGRES
API --> REDIS
WORKER --> REDIS
WORKER --> POSTGRES
```

**Diagram sources**
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/worker/src/main.ts:1-24](file://apps/worker/src/main.ts#L1-L24)
- [packages/qr-core/package.json:1-16](file://packages/qr-core/package.json#L1-L16)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [packages/auth-core/package.json:1-16](file://packages/auth-core/package.json#L1-L16)
- [packages/shared-types/package.json:1-11](file://packages/shared-types/package.json#L1-L11)
- [packages/common/package.json:1-11](file://packages/common/package.json#L1-L11)

**Section sources**
- [README.md:14-24](file://README.md#L14-L24)
- [package.json:6-9](file://package.json#L6-L9)
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)

## Core Components
This section outlines the primary building blocks and their responsibilities.

- API Application (apps/api)
  - Orchestrates domain modules and infrastructure via NestJS modules
  - Provides REST endpoints for public verification, admin operations, moderation, KYC, printing, and health checks
  - Uses a global Prisma module for database access and dependency injection

- Worker Application (apps/worker)
  - Minimal BullMQ worker configured to process a single queue (qr-anchoring)
  - Designed to be extended with real job handlers and integrations

- Shared Packages
  - @ivs/qr-core: QR domain services, repositories, HMAC key provider, and mock blockchain anchoring adapter
  - @ivs/audit-core: Audit logger abstraction enabling append-only logging
  - @ivs/auth-core: Authentication domain placeholder with peer dependencies for NestJS and Firebase Admin
  - @ivs/shared-types: Shared enums and public DTOs
  - @ivs/common: Common utilities

- Infrastructure
  - PostgreSQL for persistent storage
  - Redis for caching/rate limiting and BullMQ queues
  - Prisma for type-safe database operations

**Section sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [apps/worker/src/main.ts:1-24](file://apps/worker/src/main.ts#L1-L24)
- [packages/qr-core/package.json:1-16](file://packages/qr-core/package.json#L1-L16)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [packages/auth-core/package.json:1-16](file://packages/auth-core/package.json#L1-L16)
- [packages/shared-types/package.json:1-11](file://packages/shared-types/package.json#L1-L11)
- [packages/common/package.json:1-11](file://packages/common/package.json#L1-L11)

## Architecture Overview
The system adheres to clean architecture principles:
- Domain logic encapsulated in shared packages (e.g., @ivs/qr-core)
- Infrastructure concerns isolated behind interfaces (repositories, audit loggers)
- Controllers depend on services, not on infrastructure
- Dependency Injection resolves implementations at runtime

System boundaries:
- API boundary: HTTP controllers expose domain capabilities
- Domain boundary: Services orchestrate business logic using repositories and audit
- Infrastructure boundary: Repositories and adapters connect to databases and external systems

Data flow patterns:
- Request-boundary: API controllers receive requests, delegate to services
- Domain-processing: Services apply business rules and coordinate repositories
- Persistence-boundary: Repositories persist/read state; audit logs are appended via the audit abstraction
- Background-processing: Worker consumes queued jobs asynchronously

Integration points:
- Redis: Rate limiting, caching, and BullMQ queues
- PostgreSQL: Relational persistence via Prisma
- Firebase Admin: Authentication and identity integration (auth-core peer dependency)
- Mock blockchain anchoring: QR anchoring adapter in qr-core

```mermaid
graph TB
CLIENT["Client Apps<br/>Browser/Mobile"] --> APICTRL["API Controllers"]
APICTRL --> SVCA["Domain Services"]
SVCA --> REPO["Repositories"]
SVCA --> AUDIT["Audit Logger"]
SVCA --> EXT["External Adapters<br/>Blockchain Anchoring"]
REPO --> DB["PostgreSQL"]
AUDIT --> DB
SVCA --> REDIS["Redis<br/>Rate Limiting/Queues"]
WORKER["Worker"] --> REDIS
WORKER --> DB
```

**Diagram sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/modules/qr-core/qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [apps/api/src/modules/scan/scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)
- [apps/worker/src/main.ts:1-24](file://apps/worker/src/main.ts#L1-L24)
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)

## Detailed Component Analysis

### API Application Composition
The API application composes multiple domain modules and infrastructure:
- Domain modules: auth, health, users, sellers, products, moderation, qr-core, qr-printing, compliance, scan, fraud, audit-log, orders, escrow, webhook, admin
- Infrastructure: PrismaModule provides a globally available PrismaService

```mermaid
classDiagram
class AppModule {
+imports : Module[]
}
class PrismaModule {
+providers : PrismaService[]
+exports : PrismaService[]
}
AppModule --> PrismaModule : "uses"
note for AppModule "Imports all domain modules"
```

**Diagram sources**
- [apps/api/src/app.module.ts:21-42](file://apps/api/src/app.module.ts#L21-L42)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:4-9](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L4-L9)

**Section sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)

### QR Core Module and DI Tokens
The QR Core Module demonstrates clean architecture and DI:
- Exposes DI tokens for QR core service, repository, audit logger, and HMAC key provider
- Provides factory-based bindings for repositories and audit loggers, switching between in-memory and persistent implementations based on environment
- Injects a mock blockchain anchoring adapter for anchoring operations
- Imports the Scan Module to reuse scan-related services

```mermaid
classDiagram
class QrCoreModule {
+imports : ScanModule
+controllers : VerifyController
+providers : [RedisRateLimitService, VerifyRateLimitGuard, HMAC_KEY_PROVIDER, QR_REPOSITORY, AUDIT_LOGGER, QR_CORE_SERVICE]
+exports : [QR_CORE_SERVICE, QR_REPOSITORY, AUDIT_LOGGER]
}
class QrCoreTokens {
+QR_CORE_SERVICE : Symbol
+QR_REPOSITORY : Symbol
+AUDIT_LOGGER : Symbol
+HMAC_KEY_PROVIDER : Symbol
}
QrCoreModule --> QrCoreTokens : "uses"
```

**Diagram sources**
- [apps/api/src/modules/qr-core/qr-core.module.ts:19-52](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L52)
- [apps/api/src/modules/qr-core/qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

**Section sources**
- [apps/api/src/modules/qr-core/qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [apps/api/src/modules/qr-core/qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

### Scan Module and Repository Abstraction
The Scan Module illustrates repository abstraction and conditional binding:
- Defines a SCAN_LOG_REPOSITORY token
- Provides either an in-memory or Prisma-backed repository based on environment
- Exports scan services and repositories for downstream modules

```mermaid
classDiagram
class ScanModule {
+providers : [AntiCloneScanCounterService, ScanService, ScanFrequencyAnomalyService, SCAN_LOG_REPOSITORY]
+exports : [AntiCloneScanCounterService, ScanService, ScanFrequencyAnomalyService, SCAN_LOG_REPOSITORY]
}
```

**Diagram sources**
- [apps/api/src/modules/scan/scan.module.ts:8-24](file://apps/api/src/modules/scan/scan.module.ts#L8-L24)

**Section sources**
- [apps/api/src/modules/scan/scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)

### Domain Modules Interactions
Domain modules import QR Core and other shared modules to compose capabilities:
- ProductsModule imports QrCoreModule and exposes product and admin QR batch controllers
- SellersModule imports QrCoreModule, PrismaModule, and provides KYC-related controllers and services

```mermaid
graph LR
PRODUCTS["ProductsModule"] --> QRCORE["QrCoreModule"]
SELLERS["SellersModule"] --> QRCORE
SELLERS --> PRISMA["PrismaModule"]
```

**Diagram sources**
- [apps/api/src/modules/products/products.module.ts:8-14](file://apps/api/src/modules/products/products.module.ts#L8-L14)
- [apps/api/src/modules/sellers/sellers.module.ts:11-24](file://apps/api/src/modules/sellers/sellers.module.ts#L11-L24)

**Section sources**
- [apps/api/src/modules/products/products.module.ts:1-15](file://apps/api/src/modules/products/products.module.ts#L1-L15)
- [apps/api/src/modules/sellers/sellers.module.ts:1-25](file://apps/api/src/modules/sellers/sellers.module.ts#L1-L25)

### Worker Application and Queue Processing
The Worker application sets up a BullMQ worker bound to a specific queue:
- Reads REDIS_URL from environment
- Creates a worker for the "qr-anchoring" queue
- Logs failures for observability

```mermaid
sequenceDiagram
participant Producer as "Producer"
participant Redis as "Redis"
participant Worker as "Worker"
participant DB as "PostgreSQL"
Producer->>Redis : "Add job to 'qr-anchoring' queue"
Worker->>Redis : "Consume next job"
Redis-->>Worker : "Job payload"
Worker->>Worker : "Process job"
Worker->>DB : "Optional persistence/update"
Worker-->>Redis : "Acknowledge completion"
Worker->>Worker : "On failure, log error"
```

**Diagram sources**
- [apps/worker/src/main.ts:8-23](file://apps/worker/src/main.ts#L8-L23)

**Section sources**
- [apps/worker/src/main.ts:1-24](file://apps/worker/src/main.ts#L1-L24)

## Dependency Analysis
The dependency graph shows how applications consume shared packages and how modules depend on each other.

```mermaid
graph TB
API["apps/api"] --> QRCORE["@ivs/qr-core"]
API --> AUDITCORE["@ivs/audit-core"]
API --> AUTHCORE["@ivs/auth-core"]
API --> SHAREDTYPES["@ivs/shared-types"]
API --> COMMON["@ivs/common"]
QRCORE --> AUDITCORE
QRCORE --> COMMON
QRCORE --> SHAREDTYPES
```

**Diagram sources**
- [packages/qr-core/package.json:10-14](file://packages/qr-core/package.json#L10-L14)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [packages/auth-core/package.json:10-14](file://packages/auth-core/package.json#L10-L14)
- [packages/shared-types/package.json:1-11](file://packages/shared-types/package.json#L1-L11)
- [packages/common/package.json:1-11](file://packages/common/package.json#L1-L11)

**Section sources**
- [packages/qr-core/package.json:1-16](file://packages/qr-core/package.json#L1-L16)
- [packages/audit-core/package.json:1-11](file://packages/audit-core/package.json#L1-L11)
- [packages/auth-core/package.json:1-16](file://packages/auth-core/package.json#L1-L16)
- [packages/shared-types/package.json:1-11](file://packages/shared-types/package.json#L1-L11)
- [packages/common/package.json:1-11](file://packages/common/package.json#L1-L11)

## Performance Considerations
- Redis utilization: Rate limiting and queue processing rely on Redis; ensure adequate memory and CPU resources
- Database scaling: Use read replicas and connection pooling; monitor slow queries
- Background processing: Offload long-running tasks (e.g., anchoring) to the worker to keep the API responsive
- Caching: Employ Redis for session data, rate limits, and computed metrics
- Horizontal scaling: Scale API instances behind a load balancer; ensure stateless design for workers

## Troubleshooting Guide
Common operational issues and resolutions:
- Missing REDIS_URL in worker: The worker starts but does not attach to any queues; set REDIS_URL to enable processing
- Environment-driven repository selection: When USE_IN_MEMORY_REPOSITORIES is enabled, repositories switch to in-memory implementations; disable for persistent behavior
- Health checks: Ensure Postgres and Redis are healthy before starting API and Worker
- Secrets management: HMAC keys and JWT secrets must be provided via environment variables

**Section sources**
- [apps/worker/src/main.ts:3-7](file://apps/worker/src/main.ts#L3-L7)
- [apps/api/src/modules/qr-core/qr-core.module.ts:32-40](file://apps/api/src/modules/qr-core/qr-core.module.ts#L32-L40)
- [docker-compose.yml:12-26](file://docker-compose.yml#L12-L26)

## Conclusion
The IVS Trust Platform employs a clean, modular architecture with a clear separation between API and background processing, robust dependency injection, and reusable shared packages. Domain modules encapsulate business logic while infrastructure concerns remain decoupled. The design supports scalability through horizontal API scaling, background job processing, and environment-driven configuration for repositories and secrets. This foundation enables iterative development across QR lifecycle, moderation, KYC, printing, and compliance domains.