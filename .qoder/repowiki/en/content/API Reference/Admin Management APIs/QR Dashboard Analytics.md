# QR Dashboard Analytics

<cite>
**Referenced Files in This Document**
- [admin-qr-dashboard.controller.ts](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [admin.module.ts](file://apps/api/src/modules/admin/admin.module.ts)
- [schema.prisma](file://prisma/schema.prisma)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [api-contract.md](file://docs/api-contract.md)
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
This document describes the QR dashboard analytics administrative endpoints that provide enterprise statistics, QR code issuance metrics, verification counts, and suspicious alerts monitoring. It covers dashboard summary endpoints, enterprise listing with filtering and pagination, verification log retrieval, suspicious alert management, and a data export capability. Administrative permissions and usage patterns are also documented.

## Project Structure
The QR dashboard analytics are implemented in the admin module under the API application. The primary controller exposes multiple GET endpoints for dashboard metrics, enterprise listings, verification logs, and suspicious alerts, plus a PATCH endpoint to resolve alerts. An admin guard enforces OWNER or ADMIN roles.

```mermaid
graph TB
subgraph "API Application"
AM["AdminModule<br/>apps/api/src/modules/admin/admin.module.ts"]
AG["AdminGuard<br/>apps/api/src/modules/admin/admin.guard.ts"]
AC["AdminQrDashboardController<br/>apps/api/src/modules/admin/admin-qr-dashboard.controller.ts"]
end
subgraph "Infrastructure"
PRISMA["PrismaService<br/>via Nest DI"]
SCHEMA["Prisma Schema<br/>prisma/schema.prisma"]
end
AM --> AC
AM --> AG
AC --> PRISMA
PRISMA --> SCHEMA
```

**Diagram sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [schema.prisma:1-200](file://prisma/schema.prisma#L1-L200)

**Section sources**
- [admin.module.ts:1-13](file://apps/api/src/modules/admin/admin.module.ts#L1-L13)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)

## Core Components
- AdminQrDashboardController: Exposes dashboard analytics endpoints under /v1/admin/qr.
- AdminGuard: Enforces administrative access (OWNER or ADMIN roles).
- PrismaService: Provides database access for metrics and paginated queries.

Key endpoints:
- GET /v1/admin/qr/dashboard
- GET /v1/admin/qr/enterprises
- GET /v1/admin/qr/verification-logs
- GET /v1/admin/qr/suspicious-alerts
- PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
- GET /v1/admin/qr/export

**Section sources**
- [admin-qr-dashboard.controller.ts:7-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L7-L257)
- [admin.guard.ts:4-23](file://apps/api/src/modules/admin/admin.guard.ts#L4-L23)

## Architecture Overview
The dashboard endpoints are protected by the AdminGuard and use Prisma queries to compute metrics and fetch paginated data. Risk events are recorded via scan services and repositories.

```mermaid
sequenceDiagram
participant Client as "Admin Client"
participant Guard as "AdminGuard"
participant Ctrl as "AdminQrDashboardController"
participant DB as "PrismaService"
Client->>Guard : "HTTP request to /v1/admin/qr/*"
Guard-->>Client : "403 Forbidden if not OWNER/ADMIN"
Guard->>Ctrl : "Allow if authenticated with OWNER/ADMIN"
Client->>Ctrl : "GET /dashboard | /enterprises | /verification-logs | /suspicious-alerts | /export"
Ctrl->>DB : "Execute metrics/count queries"
DB-->>Ctrl : "Aggregated data"
Ctrl-->>Client : "JSON response"
Client->>Ctrl : "PATCH /suspicious-alerts/ : id/resolve"
Ctrl->>DB : "Update scanRiskEvent with status/resolvedAt/resolvedById"
DB-->>Ctrl : "Updated record"
Ctrl-->>Client : "Resolution response"
```

**Diagram sources**
- [admin.guard.ts:6-22](file://apps/api/src/modules/admin/admin.guard.ts#L6-L22)
- [admin-qr-dashboard.controller.ts:12-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L257)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

## Detailed Component Analysis

### Dashboard Summary Endpoint
- Path: GET /v1/admin/qr/dashboard
- Purpose: Returns enterprise totals, QR issuance counts, verification counts, open suspicious alerts, alert delta percentage over the last 30 days vs previous 30-day period, and enterprise status distribution.
- Response fields:
  - totalEnterprises: integer
  - totalQrCodesIssued: integer
  - totalVerifications: integer
  - suspiciousAlerts: integer
  - alertDeltaPercent: integer (rounded percentage change)
  - enterpriseStatus: array of objects with status and count for ACTIVE and INACTIVE

Processing logic:
- Executes concurrent counts for sellers, QR codes, scan logs, and open risk events.
- Computes current and previous 30-day alert counts and derives alertDeltaPercent.
- Builds enterpriseStatus by counting ACTIVE vs non-ACTIVE statuses.

```mermaid
flowchart TD
Start(["GET /dashboard"]) --> Metrics["Concurrent counts:<br/>sellers, qrCodes, scanLogs, open risk events"]
Metrics --> Periods["Compute time windows:<br/>current (-30 days), previous (-60 .. -30 days)"]
Periods --> AlertCounts["Count alerts in current and previous periods"]
AlertCounts --> Delta["Calculate alertDeltaPercent"]
Delta --> Status["Fetch enterprises and compute ACTIVE/INACTIVE counts"]
Status --> Build["Assemble response payload"]
Build --> End(["Return JSON"])
```

**Diagram sources**
- [admin-qr-dashboard.controller.ts:12-65](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L65)

**Section sources**
- [admin-qr-dashboard.controller.ts:12-65](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L65)

### Enterprise Listing with Filtering and Pagination
- Path: GET /v1/admin/qr/enterprises
- Query parameters:
  - search: free-text search across displayName and code (case-insensitive)
  - status: filter by seller status
  - page: page number (default 1)
  - limit: items per page (min 1, max 100)
  - sort: field to sort by ("displayName" or defaults to "createdAt")
  - direction: "asc" or "desc"
- Response shape:
  - data: array of seller records with id, code, displayName, status, createdAt (ISO string)
  - total: integer
  - page: integer
  - limit: integer

Filtering and sorting:
- where conditions combine status and OR search on displayName/code.
- Sorting supports displayName or createdAt with direction selection.

Pagination:
- take is min(limit, 100), skip computed from page and take.

**Section sources**
- [admin-qr-dashboard.controller.ts:67-119](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L67-L119)
- [schema.prisma:212-224](file://prisma/schema.prisma#L212-L224)

### Verification Log Retrieval
- Path: GET /v1/admin/qr/verification-logs
- Query parameters:
  - page: page number (default 1)
  - limit: items per page (min 1, max 100)
- Response shape:
  - data: array of scan log records with id, publicCode, result, ipHash, userAgent, createdAt (ISO string)
  - total: integer
  - page: integer
  - limit: integer

Sorting:
- Results ordered by createdAt descending.

**Section sources**
- [admin-qr-dashboard.controller.ts:121-159](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L121-L159)
- [schema.prisma:645-670](file://prisma/schema.prisma#L645-L670)

### Suspicious Alert Management
- List alerts:
  - Path: GET /v1/admin/qr/suspicious-alerts
  - Query parameters:
    - status: filter by status (OPEN, RESOLVED, DISMISSED)
    - page: page number (default 1)
    - limit: items per page (min 1, max 100)
  - Response shape:
    - data: array of risk event records with id, ruleCode, severity, message, status, resolvedAt, resolvedById, resolutionNote, createdAt (ISO string)
    - total: integer
    - page: integer
    - limit: integer

- Resolve alert:
  - Path: PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
  - Request body:
    - status: "RESOLVED" | "DISMISSED"
    - note: optional string
  - Response shape:
    - id: string
    - status: "RESOLVED" | "DISMISSED"
    - resolvedAt: ISO string or null
    - resolvedById: string or null
    - resolutionNote: string or null

Authorization:
- Requires authenticated user with OWNER or ADMIN role.

**Section sources**
- [admin-qr-dashboard.controller.ts:161-235](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L161-L235)
- [admin.guard.ts:14-22](file://apps/api/src/modules/admin/admin.guard.ts#L14-L22)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

### Data Export Functionality
- Path: GET /v1/admin/qr/export
- Purpose: Provides a snapshot summary for operational reporting.
- Response shape:
  - generatedAt: ISO timestamp
  - summary:
    - totalSellers: integer
    - totalQrCodes: integer
    - totalScans: integer
    - openAlerts: integer

Note: This endpoint returns a lightweight summary. For detailed CSV exports of verification logs or suspicious alerts, use the print/export generators in the printing module.

**Section sources**
- [admin-qr-dashboard.controller.ts:237-255](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L237-L255)

### Risk Event Recording (Context)
While not part of the dashboard controller, risk events are created during scanning and stored in the database. The scan service defines the input structure for recording risk events.

```mermaid
sequenceDiagram
participant Scanner as "Scanner"
participant ScanSvc as "ScanService"
participant Repo as "ScanLogRepository"
participant DB as "Prisma"
Scanner->>ScanSvc : "recordRiskEvent(input)"
ScanSvc->>Repo : "appendRiskEvent(input)"
Repo->>DB : "create scanRiskEvent"
DB-->>Repo : "record"
Repo-->>ScanSvc : "ScanRiskEventRecord"
ScanSvc-->>Scanner : "success"
```

**Diagram sources**
- [scan.service.ts:42-52](file://apps/api/src/modules/scan/scan.service.ts#L42-L52)
- [scan.repository.ts:158-170](file://apps/api/src/modules/scan/scan.repository.ts#L158-L170)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

**Section sources**
- [scan.service.ts:42-52](file://apps/api/src/modules/scan/scan.service.ts#L42-L52)
- [scan.repository.ts:158-170](file://apps/api/src/modules/scan/scan.repository.ts#L158-L170)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

## Dependency Analysis
- Controller depends on PrismaService for database operations.
- AdminGuard enforces role-based access control.
- Risk event model and scan log model define the underlying data structures used by the endpoints.

```mermaid
graph LR
AG["AdminGuard"] --> AC["AdminQrDashboardController"]
AC --> PRISMA["PrismaService"]
PRISMA --> SELLER["Seller model"]
PRISMA --> QRCODE["QrCode model"]
PRISMA --> SCANLOG["ScanLog model"]
PRISMA --> RISKEVENT["ScanRiskEvent model"]
```

**Diagram sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-dashboard.controller.ts:1-10](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L10)
- [schema.prisma:212-224](file://prisma/schema.prisma#L212-L224)
- [schema.prisma:494-520](file://prisma/schema.prisma#L494-L520)
- [schema.prisma:645-670](file://prisma/schema.prisma#L645-L670)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

**Section sources**
- [admin-qr-dashboard.controller.ts:1-10](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L10)
- [schema.prisma:212-224](file://prisma/schema.prisma#L212-L224)
- [schema.prisma:494-520](file://prisma/schema.prisma#L494-L520)
- [schema.prisma:645-670](file://prisma/schema.prisma#L645-L670)
- [schema.prisma:698-717](file://prisma/schema.prisma#L698-L717)

## Performance Considerations
- Concurrent queries: Dashboard metrics use Promise.all to minimize latency for independent counts.
- Pagination limits: Queries enforce a maximum limit (100) and safe default page size to prevent heavy loads.
- Index usage: Risk events and scan logs have indexes supporting status, timestamps, and foreign keys, aiding query performance.
- Sorting: Sorting by indexed fields reduces overhead.

## Troubleshooting Guide
Common issues and resolutions:
- Authentication failures:
  - Symptom: 403 Forbidden on dashboard endpoints.
  - Cause: Missing or invalid authentication, or missing OWNER/ADMIN role.
  - Resolution: Ensure bearer token is provided and user has OWNER or ADMIN role.

- Unexpected empty results:
  - Symptom: Empty enterprise or alert lists despite data.
  - Causes: Strict filters (status), small limit, or incorrect page number.
  - Resolution: Adjust query parameters (search/status/page/limit).

- High response times:
  - Symptom: Slow dashboard or listing responses.
  - Causes: Large page numbers, very high limits, or missing indexes.
  - Resolution: Reduce limit, use appropriate filters, and leverage supported sort fields.

Administrative permissions:
- Required roles: OWNER or ADMIN.
- Enforcement: AdminGuard checks user roles and rejects unauthorized requests.

**Section sources**
- [admin.guard.ts:10-22](file://apps/api/src/modules/admin/admin.guard.ts#L10-L22)
- [admin-qr-dashboard.controller.ts:67-119](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L67-L119)
- [admin-qr-dashboard.controller.ts:161-210](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L161-L210)

## Conclusion
The QR dashboard analytics module provides a comprehensive set of administrative endpoints for monitoring enterprise activity, QR issuance, verification trends, and suspicious alerts. With built-in filtering, pagination, and role-based access control, it enables efficient oversight and incident resolution. The design leverages concurrent queries and index-backed models to maintain responsiveness at scale.

## Appendices

### API Reference

- GET /v1/admin/qr/dashboard
  - Description: Returns enterprise totals, QR issuance counts, verification counts, open suspicious alerts, alert delta percentage, and enterprise status distribution.
  - Response fields: See Core Components section.

- GET /v1/admin/qr/enterprises
  - Query parameters:
    - search: string
    - status: string
    - page: number
    - limit: number
    - sort: "displayName" | "createdAt"
    - direction: "asc" | "desc"
  - Response fields: data[], total, page, limit.

- GET /v1/admin/qr/verification-logs
  - Query parameters:
    - page: number
    - limit: number
  - Response fields: data[], total, page, limit.

- GET /v1/admin/qr/suspicious-alerts
  - Query parameters:
    - status: "OPEN" | "RESOLVED" | "DISMISSED"
    - page: number
    - limit: number
  - Response fields: data[], total, page, limit.

- PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
  - Request body:
    - status: "RESOLVED" | "DISMISSED"
    - note: string (optional)
  - Response fields: id, status, resolvedAt, resolvedById, resolutionNote.

- GET /v1/admin/qr/export
  - Description: Returns a generatedAt timestamp and summary counts.
  - Response fields: generatedAt (ISO), summary: { totalSellers, totalQrCodes, totalScans, openAlerts }.

### Administrative Permissions
- Roles: OWNER, ADMIN
- Enforcement: AdminGuard validates presence of authenticated user and checks role membership.

### Usage Patterns
- Monitoring dashboard:
  - Call /v1/admin/qr/dashboard periodically to track enterprise and verification metrics.
- Investigating suspicious activity:
  - List recent alerts via /v1/admin/qr/suspicious-alerts with status=OPEN.
  - Resolve or dismiss alerts using PATCH with a resolution note.
- Auditing verification activity:
  - Retrieve recent verification logs via /v1/admin/qr/verification-logs with pagination.
- Reporting:
  - Use GET /v1/admin/qr/export for a quick operational summary snapshot.

**Section sources**
- [admin-qr-dashboard.controller.ts:12-255](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L12-L255)
- [admin.guard.ts:14-22](file://apps/api/src/modules/admin/admin.guard.ts#L14-L22)
- [api-contract.md:66-81](file://docs/api-contract.md#L66-L81)