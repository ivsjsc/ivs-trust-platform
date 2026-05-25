# Admin Management APIs

<cite>
**Referenced Files in This Document**
- [admin.module.ts](file://apps/api/src/modules/admin/admin.module.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [admin-qr-dashboard.controller.ts](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts)
- [admin-qr-batch.controller.ts](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts)
- [admin-compliance.controller.ts](file://apps/api/src/modules/compliance/admin-compliance.controller.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [admin-moderation.controller.ts](file://apps/api/src/modules/moderation/admin-moderation.controller.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [admin-seller-kyc.controller.ts](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [admin-print-jobs.controller.ts](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts)
- [admin-print-templates.controller.ts](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts)
- [admin-printer-devices.controller.ts](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
- [health.controller.ts](file://apps/api/src/modules/health/health.controller.ts)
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
This document describes the administrative management APIs that enable platform operators to oversee and manage critical trust and verification workflows. It covers:
- Role-based access control (RBAC) enforcing OWNER or ADMIN roles
- QR dashboard analytics and oversight
- Batch management for QR issuance and lifecycle control
- Compliance reporting and traceability
- Moderation oversight across AI screening, moderator, and expert tiers
- Seller KYC review workflows
- QR printing administration including jobs, templates, and devices
- Audit logging and system monitoring endpoints

The documentation provides endpoint definitions, request/response patterns, permission requirements, and operational workflows to support secure and auditable administration.

## Project Structure
Administrative capabilities are organized under dedicated NestJS modules with a shared AdminGuard that enforces RBAC. Controllers expose REST endpoints grouped by domain (dashboard, compliance, moderation, sellers, printing), while services encapsulate business logic and integrate with audit logging and persistence.

```mermaid
graph TB
subgraph "Admin Module"
AG["AdminGuard"]
AQDC["AdminQrDashboardController"]
AQBC["AdminQrBatchController"]
end
subgraph "Compliance"
AC["AdminComplianceController"]
CS["ComplianceService"]
end
subgraph "Moderation"
AMC["AdminModerationController"]
MS["ModerationService"]
end
subgraph "Sellers"
ASKC["AdminSellerKycController"]
SS["SellersService"]
end
subgraph "QR Printing"
APJC["AdminPrintJobsController"]
APTC["AdminPrintTemplatesController"]
APDC["AdminPrinterDevicesController"]
QPS["QrPrintingService"]
end
subgraph "Audit & Health"
ALR["PrismaAuditLogRepository"]
HC["HealthController"]
end
AG --> AQDC
AG --> AQBC
AG --> AC
AG --> AMC
AG --> ASKC
AG --> APJC
AG --> APTC
AG --> APDC
AC --> CS
AMC --> MS
ASKC --> SS
APJC --> QPS
APTC --> QPS
APDC --> QPS
CS --> ALR
MS --> ALR
SS --> ALR
QPS --> ALR
```

**Diagram sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-L190)
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

**Section sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)

## Core Components
- AdminGuard: Enforces OWNER or ADMIN role requirement for all admin endpoints.
- AdminQrDashboardController: Provides analytics, enterprise listing, verification logs, suspicious alerts, and export summaries.
- AdminQrBatchController: Manages QR batch creation, generation, status transitions (pending print, printed, activate, lock, void), and lookup of batches and QR codes.
- AdminComplianceController: Offers traceability endpoints for QR batches, print jobs, QR codes, and summaries for sellers/products.
- AdminModerationController: Operates moderation cases through AI screening, moderator approvals/rejections, expert decisions, and requests for more info.
- AdminSellerKycController: Approves, rejects, requests more info, and suspends seller KYC cases.
- AdminPrint Jobs/Templates/Devices Controllers: Manage print job lifecycle, templates, and printer devices.
- QrPrintingService: Implements business logic for printing workflows, validations, and audit events.
- ComplianceService: Aggregates traceability data and writes audit logs for compliance views.
- ModerationService: Orchestrates multi-tier moderation lifecycle with strict status transitions.
- SellersService: Handles KYC lifecycle transitions and administrative decisions.
- PrismaAuditLogRepository: Persists and retrieves audit log entries.
- HealthController: Public health endpoint for system monitoring.

**Section sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-L190)
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

## Architecture Overview
The admin APIs follow a layered architecture:
- Controllers enforce AdminGuard and delegate to services
- Services orchestrate domain logic, validate state transitions, and emit audit logs
- Persistence via PrismaService and audit repository
- Shared tokens and providers (e.g., QR core service, export generator) decouple implementation details

```mermaid
sequenceDiagram
participant Client as "Admin Client"
participant Guard as "AdminGuard"
participant Ctrl as "Admin Controller"
participant Svc as "Domain Service"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Client->>Guard : "HTTP Request"
Guard-->>Client : "403 Forbidden" or "Proceed"
Client->>Ctrl : "Authorized Request"
Ctrl->>Svc : "Invoke operation"
Svc->>DB : "Read/Write data"
DB-->>Svc : "Result"
Svc->>Audit : "Append audit event"
Audit-->>Svc : "Ack"
Svc-->>Ctrl : "Response"
Ctrl-->>Client : "HTTP Response"
```

**Diagram sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

## Detailed Component Analysis

### Role-Based Access Control (RBAC)
- AdminGuard validates presence of authenticated user and enforces OWNER or ADMIN roles.
- All admin controllers are protected with @UseGuards(AdminGuard).

```mermaid
flowchart TD
Start(["Incoming Request"]) --> GetUser["Extract AuthenticatedUser"]
GetUser --> HasUser{"User present?"}
HasUser --> |No| Throw403["Throw ForbiddenException"]
HasUser --> |Yes| CheckRole["Check roles: OWNER or ADMIN"]
CheckRole --> IsAdmin{"Is ADMIN/OWNER?"}
IsAdmin --> |No| Throw403
IsAdmin --> |Yes| Allow["Allow to Controller"]
```

**Diagram sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)

**Section sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)

### QR Dashboard Analytics
Endpoints:
- GET /v1/admin/qr/dashboard
- GET /v1/admin/qr/enterprises (supports search, status filter, pagination, sorting)
- GET /v1/admin/qr/verification-logs (pagination)
- GET /v1/admin/qr/suspicious-alerts (supports status filter, pagination)
- PATCH /v1/admin/qr/suspicious-alerts/:id/resolve (updates status, adds resolution note, sets resolvedById and resolvedAt)
- GET /v1/admin/qr/export

Operational highlights:
- Dashboard aggregates totals for enterprises, issued QR codes, verifications, and open suspicious alerts, and computes alert delta percentage over time windows.
- Enterprise listing supports filtering and pagination.
- Verification logs and suspicious alerts support pagination and filtering.
- Alert resolution updates status and records resolver identity and timestamp.

**Section sources**
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)

### Batch Management
Endpoints:
- POST /v1/admin/qr-batches (create batch)
- POST /v1/admin/qr-batches/:id/generate (generate QR codes for batch)
- POST /v1/admin/qr-batches/:id/pending-print
- POST /v1/admin/qr-batches/:id/printed
- POST /v1/admin/qr-batches/:id/activate
- POST /v1/admin/qr-batches/:id/lock
- POST /v1/admin/qr-batches/:id/void
- GET /v1/admin/qr-batches/:id (returns batch and associated QR codes)
- GET /v1/admin/qr-codes/:publicCode (lookup QR code)

Processing logic:
- Batch creation captures actorId for auditability.
- Generation validates batch SKU and serial numbers, then produces QR codes with product and seller summaries.
- Status transitions are executed atomically with audit logging.
- Lookup endpoints return sanitized responses with timestamps and summaries.

**Section sources**
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-L190)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

### Compliance Reporting
Endpoints:
- GET /v1/admin/compliance/qr-batches/:id/trace
- GET /v1/admin/compliance/print-jobs/:id/audit
- GET /v1/admin/compliance/qr-codes/:publicCode/trace
- GET /v1/admin/compliance/sellers/:sellerId/qr-summary
- GET /v1/admin/compliance/products/:productId/qr-summary

ComplianceService responsibilities:
- Aggregates traceability data across related entities (batches, print jobs, QR codes, sellers, products).
- Computes counts and summaries (activation counts, status distributions, risk events).
- Writes audit events for trace views.

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant AC as "AdminComplianceController"
participant CS as "ComplianceService"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>AC : "GET /qr-batches/ : id/trace"
AC->>CS : "getQrBatchTrace({id, actorId})"
CS->>DB : "Fetch batch, product, seller, QR codes, print jobs, audit logs"
DB-->>CS : "Related entities"
CS->>Audit : "Append COMPLIANCE_TRACE_VIEWED"
CS-->>AC : "Sanitized trace payload"
AC-->>Admin : "200 OK"
```

**Diagram sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)

### Moderation Oversight
Endpoints:
- GET /v1/admin/moderation/cases (list)
- GET /v1/admin/moderation/cases/:id (get)
- POST /v1/admin/moderation/cases/:id/ai-screen
- POST /v1/admin/moderation/cases/:id/moderator-approve
- POST /v1/admin/moderation/cases/:id/moderator-reject
- POST /v1/admin/moderation/cases/:id/expert-approve
- POST /v1/admin/moderation/cases/:id/expert-reject
- POST /v1/admin/moderation/cases/:id/request-more-info

ModerationService enforces strict status transitions and records decisions with audit trails. It integrates with AI screening and product status updates.

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant AMC as "AdminModerationController"
participant MS as "ModerationService"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>AMC : "POST /cases/ : id/ai-screen"
AMC->>MS : "aiScreen({caseId, actorId})"
MS->>DB : "Load case, documents, images"
MS->>MS : "Transition case to AI_SCREENING"
MS->>MS : "Call AI provider and record outcome"
MS->>DB : "Update case and decisions"
MS->>Audit : "Append AI_SCREENING_DECISION"
MS-->>AMC : "Updated case"
AMC-->>Admin : "200 OK"
```

**Diagram sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)

### Seller KYC Review
Endpoints:
- POST /v1/admin/seller-kyc/:caseId/approve
- POST /v1/admin/seller-kyc/:caseId/reject
- POST /v1/admin/seller-kyc/:caseId/request-more-info
- POST /v1/admin/seller-kyc/:caseId/suspend

SellersService manages KYC lifecycle transitions with administrative decision records and audit logging.

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant ASKC as "AdminSellerKycController"
participant SS as "SellersService"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>ASKC : "POST / : caseId/approve"
ASKC->>SS : "adminDecision({caseId, actorId, toStatus=APPROVED, reason})"
SS->>DB : "Transition KYC case"
SS->>DB : "Create decision record"
SS->>Audit : "Append SELLER_KYC_APPROVED"
SS-->>ASKC : "Updated case"
ASKC-->>Admin : "200 OK"
```

**Diagram sources**
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)

**Section sources**
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)

### QR Printing Administration
Controllers:
- AdminPrintJobsController: create, list, get, submit, approve, export, mark printing, mark printed, fail, cancel, void, activate
- AdminPrintTemplatesController: create, list, get, update, archive
- AdminPrinterDevicesController: create, list, get, update, revoke

QrPrintingService implements:
- Validation of batch eligibility and QR status before actions
- Transactional updates linking print jobs to QR code status transitions
- Audit events for job and QR status changes
- Export generation and file metadata persistence

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant APJC as "AdminPrintJobsController"
participant QPS as "QrPrintingService"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>APJC : "POST / : id/activate"
APJC->>QPS : "activatePrintJob(id, actorId)"
QPS->>DB : "Assert items activatable and update job"
QPS->>DB : "Transition linked QR codes to ACTIVATED"
QPS->>Audit : "Append PRINT_JOB_STATUS_CHANGED and PRINT_JOB_ACTIVATED"
QPS-->>APJC : "Updated job with activated QR count"
APJC-->>Admin : "200 OK"
```

**Diagram sources**
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

**Section sources**
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

### Audit Logging and System Monitoring
- PrismaAuditLogRepository persists and queries audit logs by entity, actor, or ID.
- HealthController exposes a public health endpoint for system monitoring.

```mermaid
classDiagram
class PrismaAuditLogRepository {
+create(input) AuditLogEntry
+findMany() AuditLogEntry[]
+findByEntity(entityType, entityId) AuditLogEntry[]
+findByActor(actorId) AuditLogEntry[]
+findById(id) AuditLogEntry?
}
class AuditLogger {
<<interface>>
+append(event) void
}
PrismaAuditLogRepository ..|> AuditLogger : "implements"
```

**Diagram sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

**Section sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

## Dependency Analysis
- Admin module aggregates QR dashboard and batch controllers with AdminGuard.
- Compliance, moderation, sellers, and printing modules depend on services that in turn rely on PrismaService and AuditLogger.
- Controllers are thin delegates; services encapsulate business rules and audit.

```mermaid
graph LR
AdminGuard --> AdminControllers
AdminControllers --> DomainServices
DomainServices --> PrismaService
DomainServices --> AuditLogger
AuditLogger --> PrismaAuditLogRepository
```

**Diagram sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

**Section sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

## Performance Considerations
- Use pagination parameters (page, limit) on list endpoints to avoid large payloads.
- Prefer filtering (status, search) to reduce dataset sizes.
- Batch operations (e.g., QR generation) should be executed asynchronously where applicable to prevent long-running requests.
- Audit logging is appended per operation; ensure audit volume aligns with retention policies.

## Troubleshooting Guide
Common issues and resolutions:
- 403 Forbidden: Ensure the caller has OWNER or ADMIN role; verify authentication middleware is active.
- Not Found errors: Validate resource IDs (batch, job, QR code, template, device) exist before invoking state transitions.
- Bad Request errors: Verify preconditions (e.g., batch status, QR eligibility, template/device validity) before invoking operations.
- Inconsistent states: Some operations validate internal consistency (e.g., activation checks); re-fetch resources and retry after correcting prerequisites.

**Section sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)

## Conclusion
The admin management APIs provide a comprehensive, RBAC-enforced interface for overseeing QR issuance, compliance, moderation, KYC, and printing workflows. Services enforce strict state transitions, maintain audit trails, and expose traceability endpoints to support oversight and compliance reporting. Operators can monitor system health via the public health endpoint and manage administrative tasks with robust controls and visibility.