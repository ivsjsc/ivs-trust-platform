# Compliance and Reporting

<cite>
**Referenced Files in This Document**
- [admin-compliance.controller.ts](file://apps/api/src/modules/compliance/admin-compliance.controller.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [admin-qr-dashboard.controller.ts](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [print-response.mapper.ts](file://apps/api/src/modules/qr-printing/print-response.mapper.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [app.module.ts](file://apps/api/src/app.module.ts)
- [admin-compliance-apis.md](file://docs/admin-compliance-apis.md)
- [database-schema.md](file://docs/database-schema.md)
- [architecture.md](file://docs/architecture.md)
- [phase3-qr-printing-admin-compliance.e2e-spec.ts](file://apps/api/test/phase3-qr-printing-admin-compliance.e2e-spec.ts)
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
This document describes the administrative compliance and reporting endpoints for the Trust Platform. It covers compliance monitoring dashboards, regulatory reporting interfaces, audit log viewing capabilities, and compliance violation tracking. The focus is on the admin-only compliance APIs that enable tracing QR batches, print jobs, and individual QR codes, along with dashboard views for suspicious alerts and verification logs. The documentation includes endpoint definitions, request/response schemas, workflows, and examples of compliance reporting scenarios.

## Project Structure
The compliance and reporting functionality is implemented as part of the API application module. Key modules involved:
- Compliance module: admin-only endpoints for compliance tracing and summaries
- Admin module: QR dashboard endpoints for enterprise listing, verification logs, suspicious alerts, and exports
- Audit log module: repository for append-only audit logs
- QR printing module: services and mappers for print job lifecycles and sanitization
- Scan module: repositories and services for scan logs and risk events
- App module: central module wiring

```mermaid
graph TB
subgraph "API Application"
APP["AppModule"]
COMP["ComplianceModule"]
ADM["AdminModule"]
AUD["AuditLogModule"]
QRP["QrPrintingModule"]
SCN["ScanModule"]
end
APP --> COMP
APP --> ADM
APP --> AUD
APP --> QRP
APP --> SCN
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [architecture.md:1-105](file://docs/architecture.md#L1-L105)

## Core Components
- AdminComplianceController: Exposes admin-only compliance endpoints for QR batch trace, print job audit, QR code trace, and QR summaries per seller/product.
- ComplianceService: Implements compliance tracing and summarization by aggregating data from Prisma models and writing audit logs.
- AdminQrDashboardController: Provides dashboard metrics, enterprise listing, verification logs, suspicious alerts, alert resolution, and export summary.
- AuditLogRepository: Append-only repository for audit logs with find-by-entity and find-by-actor support.
- PrintResponseMapper: Sanitizes responses to exclude sensitive QR token material and HMAC secrets.
- ScanRepository and ScanService: Manage scan logs and risk events for suspicious activity detection.

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)

## Architecture Overview
Compliance endpoints are protected by an admin guard and rely on:
- Prisma for data access across QR batches, QR codes, print jobs, audit logs, scan logs, and risk events
- Audit logger for append-only audit trail entries
- Sanitized responses to protect sensitive QR token material and HMAC secrets

```mermaid
graph TB
AC["AdminComplianceController"] --> CS["ComplianceService"]
AQ["AdminQrDashboardController"] --> PRISMA["PrismaService"]
CS --> PRISMA
CS --> AL["AuditLogger"]
PRISMA --> DB["PostgreSQL"]
AQ --> DB
CS --> PM["PrintResponseMapper"]
AQ --> PM
SCN["ScanService"] --> SCR["ScanRepository"]
SCR --> PRISMA
```

**Diagram sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-14](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L14)
- [admin-qr-dashboard.controller.ts:1-10](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L10)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)

## Detailed Component Analysis

### Compliance Tracing Endpoints
Admin-only endpoints for compliance monitoring:
- GET /v1/admin/compliance/qr-batches/:id/trace
- GET /v1/admin/compliance/print-jobs/:id/audit
- GET /v1/admin/compliance/qr-codes/:publicCode/trace
- GET /v1/admin/compliance/sellers/:sellerId/qr-summary
- GET /v1/admin/compliance/products/:productId/qr-summary

These endpoints aggregate data across QR batches, QR codes, print jobs, audit logs, scan logs, and risk events, and write an audit entry upon successful retrieval.

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant Ctrl as "AdminComplianceController"
participant Svc as "ComplianceService"
participant Repo as "PrismaService"
participant Audit as "AuditLogger"
Admin->>Ctrl : GET /v1/admin/compliance/qr-codes/ : publicCode/trace
Ctrl->>Svc : getQrCodeTrace({publicCode, actorId})
Svc->>Repo : find QR code, related entities
Repo-->>Svc : aggregated data
Svc->>Audit : append(COMPLIANCE_TRACE_VIEWED)
Svc-->>Ctrl : sanitized trace response
Ctrl-->>Admin : 200 OK trace data
```

**Diagram sources**
- [admin-compliance.controller.ts:29-35](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L29-L35)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:1-259](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L259)
- [admin-compliance-apis.md:1-30](file://docs/admin-compliance-apis.md#L1-L30)

### Compliance Trace Data Aggregation
The ComplianceService performs concurrent queries to gather:
- QR batch, product, seller, QR codes, print jobs, and audit logs for batch trace
- Template, printer device, export files, items, and audit logs for print job audit
- Product, seller, print job, status logs, scan logs, risk events, and audit logs for QR code trace
- Counts by QR status and activation metrics for seller/product summaries

It writes an audit entry for each trace operation and returns sanitized responses.

```mermaid
flowchart TD
Start(["Trace Request"]) --> LoadEntities["Load related entities<br/>and counts"]
LoadEntities --> Aggregate["Aggregate timeline and counts"]
Aggregate --> Sanitize["Sanitize response fields"]
Sanitize --> AuditWrite["Write COMPLIANCE_TRACE_VIEWED"]
AuditWrite --> Return(["Return trace"])
```

**Diagram sources**
- [compliance.service.ts:16-65](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L65)
- [compliance.service.ts:67-125](file://apps/api/src/modules/compliance/compliance.service.ts#L67-L125)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)
- [compliance.service.ts:191-249](file://apps/api/src/modules/compliance/compliance.service.ts#L191-L249)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

**Section sources**
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)

### Admin QR Dashboard
The dashboard provides:
- Global metrics: total enterprises, QR codes issued, verifications, and open suspicious alerts
- Enterprise listing with search, status filter, pagination, and sorting
- Verification logs listing with pagination
- Suspicious alerts listing with status filter, pagination, and resolution
- Export summary of key metrics

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant Dash as "AdminQrDashboardController"
participant Prisma as "PrismaService"
Admin->>Dash : GET /v1/admin/qr/dashboard
Dash->>Prisma : count entities and compute deltas
Prisma-->>Dash : metrics
Dash-->>Admin : 200 OK dashboard data
Admin->>Dash : GET /v1/admin/qr/suspicious-alerts?page&limit&status
Dash->>Prisma : findMany with filters and pagination
Prisma-->>Dash : paginated alerts
Dash-->>Admin : 200 OK alerts
```

**Diagram sources**
- [admin-qr-dashboard.controller.ts:12-65](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L65)
- [admin-qr-dashboard.controller.ts:161-210](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L161-L210)
- [admin-qr-dashboard.controller.ts:212-235](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L212-L235)

**Section sources**
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)

### Audit Log Repository
The audit log repository provides:
- Create audit log entries
- Find all audit logs ordered by creation time
- Find audit logs by entity type and ID
- Find audit logs by actor ID
- Find audit log by ID

```mermaid
classDiagram
class PrismaAuditLogRepository {
+create(input) AuditLogEntry
+findMany() AuditLogEntry[]
+findByEntity(entityType, entityId) AuditLogEntry[]
+findByActor(actorId) AuditLogEntry[]
+findById(id) AuditLogEntry?
}
```

**Diagram sources**
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

**Section sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

### Print Job Lifecycle and Sanitization
The QR printing service manages print job lifecycles and ensures sanitized responses. The print-response mapper removes sensitive fields such as QR tokens and HMAC metadata.

```mermaid
flowchart TD
A["Print Job Operation"] --> B["Transition and write status audit"]
B --> C["Read items and export files"]
C --> D["Sanitize response fields"]
D --> E["Return sanitized data"]
```

**Diagram sources**
- [qr-printing.service.ts:585-599](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L585-L599)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

**Section sources**
- [qr-printing.service.ts:1-800](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L800)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)

### Scan Logs and Risk Events
ScanService records verification scans and risk events. ScanRepository persists scan logs and risk events, hashing IPs and device fingerprints for privacy.

```mermaid
sequenceDiagram
participant Client as "Client"
participant ScanSvc as "ScanService"
participant Repo as "ScanRepository"
participant Prisma as "PrismaService"
Client->>ScanSvc : recordVerifyScan(...)
ScanSvc->>Repo : append(scanLogInput)
Repo->>Prisma : create(scanLog)
Prisma-->>Repo : persisted scan log
Repo-->>ScanSvc : ScanLogRecord
ScanSvc-->>Client : persisted scan log
Client->>ScanSvc : recordRiskEvent(...)
ScanSvc->>Repo : appendRiskEvent(riskEventInput)
Repo->>Prisma : create(scanRiskEvent)
Prisma-->>Repo : persisted risk event
Repo-->>ScanSvc : ScanRiskEventRecord
ScanSvc-->>Client : persisted risk event
```

**Diagram sources**
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)

**Section sources**
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

## Dependency Analysis
Compliance and reporting endpoints depend on:
- AdminGuard for role-based access control
- PrismaService for data persistence
- AuditLogger for append-only audit trail
- PrintResponseMapper for response sanitization
- ScanRepository for scan and risk event persistence

```mermaid
graph TB
AG["AdminGuard"] --> AC["AdminComplianceController"]
AC --> CS["ComplianceService"]
CS --> PRISMA["PrismaService"]
CS --> AUD["AuditLogger"]
CS --> PM["PrintResponseMapper"]
AQ["AdminQrDashboardController"] --> PRISMA
AQ --> PM
SCN["ScanService"] --> SCR["ScanRepository"]
SCR --> PRISMA
```

**Diagram sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-compliance.controller.ts:1-10](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L10)
- [compliance.service.ts:1-14](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L14)
- [admin-qr-dashboard.controller.ts:1-10](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L10)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)

**Section sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

## Performance Considerations
- Concurrent data loading: ComplianceService uses Promise.all to fetch related entities efficiently.
- Pagination: Admin dashboard endpoints support pagination to limit response sizes.
- Sanitization overhead: PrintResponseMapper recursively removes sensitive fields; keep payloads minimal to reduce processing cost.
- Audit writes: Each trace operation appends an audit log; ensure audit storage is indexed appropriately.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Authentication errors: Ensure admin role header is present; AdminGuard rejects unauthenticated or unauthorized requests.
- Entity not found: Compliance endpoints throw not-found errors when QR batches, print jobs, QR codes, sellers, or products are missing.
- Data leakage prevention: Responses are sanitized to exclude sensitive fields; verify that no secret fields are inadvertently included.
- Audit trail completeness: Verify that trace operations write audit entries for compliance tracking.

**Section sources**
- [admin.guard.ts:6-23](file://apps/api/src/modules/admin/admin.guard.ts#L6-L23)
- [compliance.service.ts:19-21](file://apps/api/src/modules/compliance/compliance.service.ts#L19-L21)
- [compliance.service.ts:67-72](file://apps/api/src/modules/compliance/compliance.service.ts#L67-L72)
- [compliance.service.ts:127-132](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L132)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

## Conclusion
The compliance and reporting endpoints provide comprehensive administrative oversight for QR issuance, printing, activation, and verification. They offer traceability via batch, print job, and QR code views, maintain an append-only audit trail, and present actionable dashboards for suspicious alerts and verification logs. The design emphasizes data safety through sanitization and strict access control, preparing the platform for production-grade regulatory adherence.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Endpoint Reference and Schemas

- GET /v1/admin/compliance/qr-batches/:id/trace
  - Description: Retrieve QR batch trace with product/seller summaries, QR status counts, print jobs, void/lock/recall/expiry counts, and audit timeline.
  - Path parameters:
    - id (string, required): QR batch identifier
  - Response fields (example):
    - batch: id, status, quantity, productId, sellerId, createdAt
    - productSummary: id, code, name, brand, category, publicRef, status
    - sellerSummary: id, code, displayName, status
    - generatedCount: number
    - activationCount: number
    - qrCodeStatusCounts: object
    - printJobsSummary: array
    - voidLockRecallInfo: object
    - auditTimeline: array
  - Notes: Returns sanitized response; audit entry written on success.

- GET /v1/admin/compliance/print-jobs/:id/audit
  - Description: Retrieve print job audit with template/device info, export files, lifecycle timeline, actor summary, item counts, and paginated audit logs.
  - Path parameters:
    - id (string, required): Print job identifier
  - Query parameters:
    - page (number, optional): Page number (default 1)
    - limit (number, optional): Items per page (default 20, max 100)
  - Response fields (example):
    - printJob: object
    - template: object (optional)
    - printer: object (optional)
    - exportFiles: array
    - lifecycleTimeline: array
    - actorSummary: array
    - itemCountsByStatus: object
    - auditLogs: pagination envelope
  - Notes: Returns sanitized response; audit entry written on success.

- GET /v1/admin/compliance/qr-codes/:publicCode/trace
  - Description: Retrieve QR code trace with current status, batch info, product/seller summaries, print job summary, activation info, scan summary, risk events summary, and combined audit/status timeline.
  - Path parameters:
    - publicCode (string, required): Public QR code identifier
  - Response fields (example):
    - publicCode: string
    - currentStatus: string
    - qrBatchId: string
    - batchStatus: string
    - productSummary: object
    - sellerSummary: object
    - printJobSummary: object
    - activationInfo: object
    - scanSummary: object
    - riskEventsSummary: object
    - auditTimeline: array
  - Notes: Returns sanitized response; audit entry written on success.

- GET /v1/admin/compliance/sellers/:sellerId/qr-summary
  - Description: Retrieve QR summary for a seller including total batches, QR codes, counts by QR status, print job counts by status, and activation count.
  - Path parameters:
    - sellerId (string, required): Seller identifier
  - Response fields (example):
    - sellerSummary: object
    - totalBatches: number
    - totalQrCodes: number
    - countsByQrStatus: object
    - printJobCountsByStatus: object
    - activationCount: number
  - Notes: Returns sanitized response; audit entry written on success.

- GET /v1/admin/compliance/products/:productId/qr-summary
  - Description: Retrieve QR summary for a product including total batches, QR codes, counts by QR status, print job counts by status, and activation count.
  - Path parameters:
    - productId (string, required): Product identifier
  - Response fields (example):
    - productSummary: object
    - totalBatches: number
    - totalQrCodes: number
    - countsByQrStatus: object
    - printJobCountsByStatus: object
    - activationCount: number
  - Notes: Returns sanitized response; audit entry written on success.

- GET /v1/admin/qr/dashboard
  - Description: Retrieve global compliance metrics including total enterprises, QR codes issued, verifications, open suspicious alerts, alert delta percent, and enterprise status distribution.
  - Response fields (example):
    - totalEnterprises: number
    - totalQrCodesIssued: number
    - totalVerifications: number
    - suspiciousAlerts: number
    - alertDeltaPercent: number
    - enterpriseStatus: array

- GET /v1/admin/qr/enterprises
  - Description: List enterprises with search, status filter, pagination, and sorting.
  - Query parameters:
    - search (string, optional): Search term (case-insensitive)
    - status (string, optional): Status filter
    - page (string, optional): Page number
    - limit (string, optional): Items per page
    - sort (string, optional): Sort field (id, displayName, createdAt)
    - direction (string, optional): Sort direction (asc, desc)
  - Response fields (example):
    - data: array of enterprises
    - total: number
    - page: number
    - limit: number

- GET /v1/admin/qr/verification-logs
  - Description: List verification logs with pagination.
  - Query parameters:
    - page (string, optional): Page number
    - limit (string, optional): Items per page
  - Response fields (example):
    - data: array of verification logs
    - total: number
    - page: number
    - limit: number

- GET /v1/admin/qr/suspicious-alerts
  - Description: List suspicious alerts with status filter, pagination.
  - Query parameters:
    - status (string, optional): Alert status
    - page (string, optional): Page number
    - limit (string, optional): Items per page
  - Response fields (example):
    - data: array of alerts
    - total: number
    - page: number
    - limit: number

- PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
  - Description: Resolve a suspicious alert.
  - Path parameters:
    - id (string, required): Alert identifier
  - Request body:
    - status (enum: RESOLVED, DISMISSED, required)
    - note (string, optional): Resolution note
  - Response fields (example):
    - id: string
    - status: string
    - resolvedAt: string (ISO date)
    - resolvedById: string
    - resolutionNote: string

- GET /v1/admin/qr/export
  - Description: Export summary of key metrics.
  - Response fields (example):
    - generatedAt: string (ISO date)
    - summary: object
      - totalSellers: number
      - totalQrCodes: number
      - totalScans: number
      - openAlerts: number

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [admin-compliance-apis.md:1-30](file://docs/admin-compliance-apis.md#L1-L30)

### Data Models and Relationships
The compliance and reporting features rely on the following database entities and relationships:

```mermaid
erDiagram
SELLER {
string id PK
string code
string displayName
string status
timestamp createdAt
timestamp updatedAt
}
PRODUCT {
string id PK
string sellerId FK
string code
string name
string brand
string category
string publicRef
string status
timestamp createdAt
timestamp updatedAt
}
QRBATCH {
string id PK
string sellerId FK
string productId FK
number quantity
string status
timestamp createdAt
timestamp updatedAt
}
QRCODE {
string id PK
string batchId FK
string productId FK
string publicCode
string status
string qrTokenHash
string signature
string hmacKid
string productHash
timestamp activatedAt
timestamp createdAt
timestamp updatedAt
}
PRINTJOB {
string id PK
string qrBatchId FK
string productId FK
string sellerId FK
string templateId FK
string printerDeviceId FK
number quantity
string status
timestamp approvedAt
timestamp exportedAt
timestamp printedAt
timestamp activatedAt
timestamp cancelledAt
timestamp createdAt
timestamp updatedAt
}
PRINTJOBITEM {
string id PK
string printJobId FK
string qrCodeId FK
string publicCode
string serialNo
string status
timestamp printedAt
timestamp createdAt
}
PRINTTEMPLATE {
string id PK
string code
string name
string description
number widthMm
number heightMm
number dpi
string format
json layoutJson
string status
timestamp createdAt
timestamp updatedAt
}
PRINTERDEVICE {
string id PK
string code
string name
string provider
string model
string status
string location
json metadataJson
timestamp createdAt
timestamp updatedAt
}
PRINTEXPORTFILE {
string id PK
string printJobId FK
string format
string storageKey
string checksum
number fileSize
timestamp generatedAt
string generatedBy
timestamp createdAt
}
AUDITLOG {
string id PK
string actorId
string action
string entityType
string entityId
json before
json after
string reason
json metadata
timestamp createdAt
}
SCANLOG {
string id PK
string qrCodeId FK
string publicCode
string result
string qrStatus
string ipHash
string deviceFingerprintHash
string userAgent
string userId
number latitude
number longitude
timestamp createdAt
}
SCANRISKEVENT {
string id PK
string scanLogId FK
string qrCodeId FK
string ruleCode
string severity
string message
string dedupeKey
json metadata
timestamp createdAt
}
SELLER ||--o{ QRBATCH : "owns"
PRODUCT ||--o{ QRBATCH : "produces"
QRBATCH ||--o{ QRCODE : "generates"
QRBATCH ||--o{ PRINTJOB : "sources"
PRINTJOB ||--o{ PRINTJOBITEM : "contains"
PRINTJOB ||--o{ PRINTEXPORTFILE : "produces"
PRINTJOB ||--|| PRINTTEMPLATE : "uses"
PRINTJOB ||--|| PRINTERDEVICE : "prints on"
QRCODE ||--o{ SCANLOG : "scanned"
SCANLOG ||--o{ SCANRISKEVENT : "triggers"
```

**Diagram sources**
- [database-schema.md:73-148](file://docs/database-schema.md#L73-L148)

**Section sources**
- [database-schema.md:1-168](file://docs/database-schema.md#L1-L168)

### Compliance Workflows and Examples

- Example: Generate a compliance report for a QR batch
  - Steps:
    - Call GET /v1/admin/compliance/qr-batches/:id/trace
    - Review batch, product, seller summaries, QR status counts, print jobs, and audit timeline
    - Use audit timeline to identify anomalies or policy violations
  - Expected outcome: A comprehensive trace suitable for internal audit and regulatory reporting.

- Example: Investigate a suspicious QR code
  - Steps:
    - Call GET /v1/admin/compliance/qr-codes/:publicCode/trace
    - Review activation info, scan summary, risk events summary, and combined audit/status timeline
    - Cross-reference with suspicious alerts and verification logs
  - Expected outcome: Evidence trail for compliance review and potential enforcement actions.

- Example: Monitor enterprise-level compliance
  - Steps:
    - Call GET /v1/admin/qr/dashboard for metrics
    - Call GET /v1/admin/qr/enterprises for enterprise listing and status
    - Call GET /v1/admin/qr/suspicious-alerts for unresolved alerts
    - Call GET /v1/admin/qr/export for summary export
  - Expected outcome: Executive dashboard for compliance oversight and reporting.

**Section sources**
- [phase3-qr-printing-admin-compliance.e2e-spec.ts:272-337](file://apps/api/test/phase3-qr-printing-admin-compliance.e2e-spec.ts#L272-L337)
- [admin-qr-dashboard.controller.ts:12-65](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L65)
- [admin-qr-dashboard.controller.ts:67-119](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L67-L119)
- [admin-qr-dashboard.controller.ts:161-210](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L161-L210)
- [admin-qr-dashboard.controller.ts:237-255](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L237-L255)