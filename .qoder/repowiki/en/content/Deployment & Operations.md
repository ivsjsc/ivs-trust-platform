# Deployment & Operations

<cite>
**Referenced Files in This Document**
- [docker-compose.yml](file://docker-compose.yml)
- [apps/api/Dockerfile](file://apps/api/Dockerfile)
- [apps/worker/Dockerfile](file://apps/worker/Dockerfile)
- [package.json](file://package.json)
- [README.md](file://README.md)
- [docs/PRODUCTION_DEPLOY.md](file://docs/PRODUCTION_DEPLOY.md)
- [prisma/schema.prisma](file://prisma/schema.prisma)
- [apps/api/src/app.module.ts](file://apps/api/src/app.module.ts)
- [apps/api/src/main.ts](file://apps/api/src/main.ts)
- [apps/api/src/infrastructure/prisma/prisma.module.ts](file://apps/api/src/infrastructure/prisma/prisma.module.ts)
- [apps/api/src/infrastructure/prisma/prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)
- [apps/api/src/modules/health/health.controller.ts](file://apps/api/src/modules/health/health.controller.ts)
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
This document provides comprehensive deployment and operations guidance for the IVS Trust Platform. It covers production deployment architecture using Docker containers, environment configuration management, scaling considerations, container orchestration setup, database migration strategies, service discovery mechanisms, monitoring and observability, logging configuration, alerting systems, backup and disaster recovery procedures, security hardening, performance optimization, troubleshooting, maintenance procedures, operational best practices, capacity planning, cost optimization, and operational metrics tracking.

## Project Structure
The platform is a NestJS-based monorepo with two primary services:
- API service: exposes REST endpoints and internal modules for QR lifecycle, KYC, moderation, printing, scanning, and compliance.
- Worker service: runs background jobs via BullMQ.

Infrastructure dependencies include PostgreSQL (via Prisma) and Redis (rate limiting and queues). The repository includes local Docker Compose for development and a production deployment guide for Google Cloud Run.

```mermaid
graph TB
subgraph "Local Dev"
DC["docker-compose.yml"]
PG["PostgreSQL"]
RD["Redis"]
API["API Service<br/>apps/api/Dockerfile"]
WRK["Worker Service<br/>apps/worker/Dockerfile"]
end
subgraph "Production"
CR["Cloud Run Service<br/>ivs-trust-api"]
DB["Cloud SQL PostgreSQL"]
RS["Memorystore Redis"]
SEC["Secret Manager"]
end
DC --> PG
DC --> RD
DC --> API
DC --> WRK
API --> DB
WRK --> DB
API --> RS
WRK --> RS
CR --> DB
CR --> RS
CR --> SEC
```

**Diagram sources**
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)
- [apps/api/Dockerfile:1-29](file://apps/api/Dockerfile#L1-L29)
- [apps/worker/Dockerfile:1-29](file://apps/worker/Dockerfile#L1-L29)
- [docs/PRODUCTION_DEPLOY.md:1-110](file://docs/PRODUCTION_DEPLOY.md#L1-L110)

**Section sources**
- [README.md:1-42](file://README.md#L1-L42)
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)
- [apps/api/Dockerfile:1-29](file://apps/api/Dockerfile#L1-L29)
- [apps/worker/Dockerfile:1-29](file://apps/worker/Dockerfile#L1-L29)
- [docs/PRODUCTION_DEPLOY.md:1-110](file://docs/PRODUCTION_DEPLOY.md#L1-L110)

## Core Components
- API Service
  - Built as a single-container image from the API workspace.
  - Exposes a health endpoint and supports CORS configuration via environment variables.
  - Integrates Prisma for database access and Redis for rate limiting and caching.
- Worker Service
  - Runs BullMQ jobs for background tasks.
  - Shares the same base image build pipeline as the API service.
- Infrastructure
  - PostgreSQL managed externally in production; local development uses Docker volume-backed Postgres.
  - Redis managed externally in production; local development uses Docker-managed Redis.
- Configuration Management
  - Environment variables drive runtime behavior (database, Redis, secrets, rate limits, CORS).
  - Production secrets are stored in Secret Manager and injected at runtime.

**Section sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [apps/api/src/infrastructure/prisma/prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)
- [apps/api/src/modules/health/health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [docker-compose.yml:28-78](file://docker-compose.yml#L28-L78)
- [docs/PRODUCTION_DEPLOY.md:15-30](file://docs/PRODUCTION_DEPLOY.md#L15-L30)

## Architecture Overview
The production architecture centers on Google Cloud Run for the API service, with Cloud SQL for PostgreSQL and Memorystore Redis. Secrets are managed by Secret Manager. The worker service can be similarly containerized and orchestrated independently.

```mermaid
graph TB
LB["Load Balancer / Cloud Run"]
API["API Service (Cloud Run)"]
WRK["Worker Service (Containerized)"]
DB["Cloud SQL PostgreSQL"]
RS["Memorystore Redis"]
SM["Secret Manager"]
LB --> API
API --> DB
API --> RS
WRK --> DB
WRK --> RS
API --> SM
WRK --> SM
```

**Diagram sources**
- [docs/PRODUCTION_DEPLOY.md:3-14](file://docs/PRODUCTION_DEPLOY.md#L3-L14)
- [docs/PRODUCTION_DEPLOY.md:15-30](file://docs/PRODUCTION_DEPLOY.md#L15-L30)

## Detailed Component Analysis

### API Service Deployment
- Containerization
  - Multi-stage Docker build copies shared packages and Prisma client artifacts into the runtime image.
  - Command starts the compiled NestJS application.
- Environment Configuration
  - Required variables include database URL, Redis URL, JWT secrets, QR HMAC keys, and CORS origins.
  - Production requires secrets injection via Secret Manager.
- Health Endpoint
  - Public endpoint returns service status and timestamp for readiness/liveness checks.

```mermaid
sequenceDiagram
participant Client as "Client"
participant API as "API Service"
participant DB as "PostgreSQL"
participant Cache as "Redis"
Client->>API : GET /health
API->>DB : Ping (via Prisma)
DB-->>API : OK
API->>Cache : Ping
Cache-->>API : OK
API-->>Client : {status : "ok",timestamp : ...}
```

**Diagram sources**
- [apps/api/src/modules/health/health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [apps/api/src/infrastructure/prisma/prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)

**Section sources**
- [apps/api/Dockerfile:1-29](file://apps/api/Dockerfile#L1-L29)
- [apps/api/src/main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [apps/api/src/modules/health/health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [docs/PRODUCTION_DEPLOY.md:15-30](file://docs/PRODUCTION_DEPLOY.md#L15-L30)

### Worker Service Deployment
- Containerization
  - Mirrors the API service build process for consistency.
- Background Jobs
  - Uses BullMQ; configure queue names, retry policies, and concurrency via environment variables as needed.

```mermaid
flowchart TD
Start(["Worker Start"]) --> LoadEnv["Load Environment Variables"]
LoadEnv --> ConnectDB["Connect to Database"]
ConnectDB --> ConnectRedis["Connect to Redis"]
ConnectRedis --> StartQueue["Start BullMQ Worker"]
StartQueue --> ProcessJobs["Process Jobs"]
ProcessJobs --> Heartbeat["Periodic Heartbeat"]
Heartbeat --> ProcessJobs
```

**Diagram sources**
- [apps/worker/Dockerfile:1-29](file://apps/worker/Dockerfile#L1-L29)
- [package.json](file://package.json#L34)

**Section sources**
- [apps/worker/Dockerfile:1-29](file://apps/worker/Dockerfile#L1-L29)
- [package.json](file://package.json#L34)

### Database Schema and Migrations
- Schema Definition
  - Centralized in Prisma schema with rich enumerations and entity relationships for KYC, moderation, QR lifecycle, printing, scanning, and compliance.
- Migrations
  - Production migrations are applied via Prisma CLI against the Cloud SQL instance.
  - Use a dedicated CI/CD step to apply migrations before deploying new revisions.

```mermaid
erDiagram
USER {
string id PK
string firebaseUid
string email UK
string phone UK
string displayName
string status
json metadata
timestamp created_at
timestamp updated_at
}
ROLE {
string id PK
string code UK
string name
string description
timestamp created_at
timestamp updated_at
}
PERMISSION {
string id PK
string code UK
string name
string description
timestamp created_at
timestamp updated_at
}
USER_ROLE {
string id PK
string userId FK
string roleId FK
timestamp created_at
}
SELLER {
string id PK
string ownerUserId
string code UK
string displayName
string status
json metadata
timestamp created_at
timestamp updated_at
}
PRODUCT {
string id PK
string sellerId FK
string code UK
string name
string brand
string category
string publicRef
int version
string status
json metadata
timestamp created_at
timestamp updated_at
}
QRCODE {
string id PK
string batchId
string publicCode UK
string qrTokenHash UK
string productHash
string payloadVersion
string hmacKid
string signature
string status
string productId FK
string skuId
string productBatchId
string serialNo UK
string sellerId FK
timestamp activatedAt
timestamp expiresAt
json metadata
timestamp created_at
timestamp updated_at
}
SCANLOG {
string id PK
string qrCodeId FK
string publicCode
string result
string qrStatus
string ipAddress
string ipHash
string deviceFingerprintHash
string userAgent
string userId
boolean gpsConsent
decimal latitude
decimal longitude
int riskScore
json metadata
timestamp created_at
}
USER ||--o{ USER_ROLE : has
ROLE ||--o{ USER_ROLE : assigned_to
USER ||--o{ SELLER : owns
SELLER ||--o{ PRODUCT : creates
PRODUCT ||--o{ QRCODE : generates
QRCODE ||--o{ SCANLOG : scanned_by
```

**Diagram sources**
- [prisma/schema.prisma:149-224](file://prisma/schema.prisma#L149-L224)
- [prisma/schema.prisma:295-327](file://prisma/schema.prisma#L295-L327)
- [prisma/schema.prisma:494-520](file://prisma/schema.prisma#L494-L520)
- [prisma/schema.prisma:645-670](file://prisma/schema.prisma#L645-L670)

**Section sources**
- [prisma/schema.prisma:1-800](file://prisma/schema.prisma#L1-L800)
- [docs/PRODUCTION_DEPLOY.md:41-49](file://docs/PRODUCTION_DEPLOY.md#L41-L49)

### Container Orchestration and Scaling
- Cloud Run
  - Managed platform with automatic scaling; configured min/max instances and memory/CPU.
  - Port 3000; CORS origins configurable via environment variable.
- Local Docker Compose
  - Provides a reproducible local stack with health checks for Postgres and Redis.
- Scaling Considerations
  - Horizontal scaling via replicas; ensure stateless API design and externalized state (DB, Redis).
  - Rate limiting and anomaly detection are enforced at the API boundary.

**Section sources**
- [docs/PRODUCTION_DEPLOY.md:3-14](file://docs/PRODUCTION_DEPLOY.md#L3-L14)
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)

### Service Discovery and Networking
- Internal Services
  - API and Worker communicate via database and Redis; no explicit service discovery required.
- External Dependencies
  - Cloud SQL and Memorystore are referenced via URLs; ensure VPC egress and IAM permissions are configured.
- CORS
  - Origins are parsed from environment variables and applied at the framework level.

**Section sources**
- [apps/api/src/main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [docs/PRODUCTION_DEPLOY.md:21-23](file://docs/PRODUCTION_DEPLOY.md#L21-L23)

### Monitoring and Observability
- Health Checks
  - Use the public health endpoint for load balancer health probes.
- Logging
  - Leverage Cloud Run’s built-in structured logging; ensure log levels are set appropriately in production.
- Metrics
  - Track request latency, error rates, queue backlog, and database connection pool utilization.
- Alerting
  - Configure alerts for health check failures, high error rates, queue depth thresholds, and database connectivity issues.

**Section sources**
- [apps/api/src/modules/health/health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [docs/PRODUCTION_DEPLOY.md:84-98](file://docs/PRODUCTION_DEPLOY.md#L84-L98)

### Security Hardening
- Secrets Management
  - Store secrets in Secret Manager; inject via Cloud Run environment variables/secrets.
- Authentication Headers
  - Disallow insecure header modes in production.
- CORS
  - Restrict origins to known frontends.
- Database Access
  - Use cloud-native database connections with least-privilege IAM roles.
- Audit and Compliance
  - Append-only audit logs are part of the domain design.

**Section sources**
- [docs/PRODUCTION_DEPLOY.md:15-30](file://docs/PRODUCTION_DEPLOY.md#L15-L30)
- [README.md:35-42](file://README.md#L35-L42)

### Backup and Disaster Recovery
- Database Backups
  - Use managed backups for Cloud SQL; retain rotation policy aligned with RPO/RTO targets.
- Migration Rollback
  - The production guide documents rollback steps for both service revisions and database migrations.
- Secrets Rotation
  - Rotate secrets and redeploy; ensure zero-downtime transitions.

**Section sources**
- [docs/PRODUCTION_DEPLOY.md:41-49](file://docs/PRODUCTION_DEPLOY.md#L41-L49)
- [docs/PRODUCTION_DEPLOY.md:100-109](file://docs/PRODUCTION_DEPLOY.md#L100-L109)

### Operational Procedures
- Smoke Testing
  - Verify health endpoint, public verification, and admin access controls after deployment.
- Maintenance Windows
  - Schedule deployments during low-traffic periods; leverage traffic splitting for safe rollouts.
- Capacity Planning
  - Monitor CPU/memory saturation, queue depths, and database throughput; adjust Cloud Run autoscaling and resource allocations accordingly.

**Section sources**
- [docs/PRODUCTION_DEPLOY.md:84-98](file://docs/PRODUCTION_DEPLOY.md#L84-L98)

## Dependency Analysis
The API module composes multiple feature modules and integrates Prisma for persistence. The Prisma service encapsulates client lifecycle and can be globally injected.

```mermaid
classDiagram
class AppModule {
+imports
}
class PrismaModule {
+providers
+exports
}
class PrismaService {
+onModuleInit()
+onModuleDestroy()
}
AppModule --> PrismaModule : "imports"
PrismaModule --> PrismaService : "provides"
```

**Diagram sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [apps/api/src/infrastructure/prisma/prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)

**Section sources**
- [apps/api/src/app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [apps/api/src/infrastructure/prisma/prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [apps/api/src/infrastructure/prisma/prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)

## Performance Considerations
- Container Images
  - Multi-stage builds reduce runtime image size; ensure minimal dependencies in production images.
- Database
  - Use connection pooling and Prisma’s optimized queries; monitor slow queries and index usage.
- Redis
  - Tune TTLs, rate limit windows, and key namespaces; avoid key leaks.
- Queueing
  - Configure queue priorities and retry policies; monitor dead-letter queues.
- Autoscaling
  - Right-size Cloud Run resources; enable scale-to-zero for cost savings with acceptable cold starts.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Health Check Failures
  - Confirm database and Redis connectivity; verify environment variables and secret injection.
- CORS Errors
  - Ensure FRONTEND_ORIGINS matches the client origin and is properly comma-separated.
- Migration Issues
  - Validate DATABASE_URL and run migrations prior to deployment; follow rollback steps if needed.
- Secret Rotation
  - Redeploy with updated secrets; confirm service restarts without downtime.
- Queue Backlog
  - Inspect worker logs, adjust concurrency, and review job processing logic.

**Section sources**
- [apps/api/src/modules/health/health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [apps/api/src/main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [docs/PRODUCTION_DEPLOY.md:41-49](file://docs/PRODUCTION_DEPLOY.md#L41-L49)
- [docs/PRODUCTION_DEPLOY.md:100-109](file://docs/PRODUCTION_DEPLOY.md#L100-L109)

## Conclusion
The IVS Trust Platform is designed for containerized deployment with clear separation of concerns between the API and worker services. Production-grade configurations emphasize secrets management, strict CORS, health monitoring, and robust migration strategies. By leveraging Cloud Run, Cloud SQL, and Memorystore, teams can achieve scalable, secure, and observable operations while maintaining operational simplicity.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Environment Variables Reference
- Required for production:
  - NODE_ENV, PORT, DATABASE_URL, REDIS_URL, FRONTEND_ORIGINS, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, QR_HMAC_KEYS, QR_HMAC_ACTIVE_KID, FIREBASE_PROJECT_ID or FIREBASE_SERVICE_ACCOUNT_JSON, ALLOW_INSECURE_AUTH_HEADERS.

**Section sources**
- [docs/PRODUCTION_DEPLOY.md:15-30](file://docs/PRODUCTION_DEPLOY.md#L15-L30)

### Local Development with Docker Compose
- Stand up Postgres and Redis quickly for local testing.
- Build and run API and Worker containers with appropriate environment variables.

**Section sources**
- [docker-compose.yml:1-81](file://docker-compose.yml#L1-L81)
- [README.md:26-33](file://README.md#L26-L33)