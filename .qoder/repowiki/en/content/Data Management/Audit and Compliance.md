# Audit and Compliance

<cite>
**Referenced Files in This Document**
- [audit-log.module.ts](file://apps/api/src/modules/audit-log/audit-log.module.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
- [compliance.module.ts](file://apps/api/src/modules/compliance/compliance.module.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [admin-compliance.controller.ts](file://apps/api/src/modules/compliance/admin-compliance.controller.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [admin-seller-kyc.controller.ts](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [prisma-audit.logger.ts](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts)
- [qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)
- [schema.prisma](file://prisma/schema.prisma)
- [audit-core package.json](file://packages/audit-core/package.json)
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
This document explains the IVS Trust Platform’s audit logging and compliance systems. It covers the append-only audit logging architecture, privacy-preserving scan logging, compliance reporting APIs, risk event tracking, and the integration between audit logs and fraud detection. It also outlines administrative controls, compliance timelines, and how suspicious activities trigger compliance alerts and risk events.

## Project Structure
The audit and compliance features span several modules:
- Audit logging: repository and logger wiring via the QR core module
- Compliance reporting: admin-facing controllers and service orchestrating cross-entity traces
- Privacy-preserving scan logging: repositories and services capturing scans with hashed identifiers
- Moderation and KYC: services that emit audit events for decisions and lifecycle transitions
- Infrastructure: Prisma service and schema define persistence for audit logs, scan logs, risk events, and related entities

```mermaid
graph TB
subgraph "API Modules"
ACL["Audit Log Module<br/>audit-log.module.ts"]
COM["Compliance Module<br/>compliance.module.ts"]
MOD["Moderation Module<br/>moderation.service.ts"]
SEL["Sellers Module<br/>sellers.service.ts"]
SCN["Scan Module<br/>scan.repository.ts / scan.service.ts"]
QRC["QR Core Module<br/>qr-core.module.ts"]
end
subgraph "Infrastructure"
PRISMA["Prisma Service<br/>prisma.service.ts"]
SCHEMA["Prisma Schema<br/>schema.prisma"]
end
ACL --> PRISMA
COM --> PRISMA
MOD --> PRISMA
SEL --> PRISMA
SCN --> PRISMA
QRC --> PRISMA
PRISMA --> SCHEMA
```

**Diagram sources**
- [audit-log.module.ts:1-5](file://apps/api/src/modules/audit-log/audit-log.module.ts#L1-L5)
- [compliance.module.ts:1-13](file://apps/api/src/modules/compliance/compliance.module.ts#L1-L13)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)
- [schema.prisma](file://prisma/schema.prisma)

**Section sources**
- [audit-log.module.ts:1-5](file://apps/api/src/modules/audit-log/audit-log.module.ts#L1-L5)
- [compliance.module.ts:1-13](file://apps/api/src/modules/compliance/compliance.module.ts#L1-L13)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)
- [schema.prisma](file://prisma/schema.prisma)

## Core Components
- Audit log repository: persistent store for audit entries with CRUD and lookup by entity/actor
- Audit logger: injected into core services to record lifecycle and administrative actions
- Compliance service: aggregates audit logs, scan logs, risk events, and entity state for admin reports
- Scan logging: records verification scans with privacy-preserving identifiers and risk events
- Moderation and KYC services: emit audit events for decisions and status transitions
- Prisma schema: defines tables for audit logs, scan logs, risk events, and related entities

**Section sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma-audit.logger.ts:1-13](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L1-L13)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [schema.prisma](file://prisma/schema.prisma)

## Architecture Overview
The system follows an append-only audit logging pattern. Services inject an AuditLogger to capture immutable events. Compliance reporting composes timelines from audit logs, scan logs, and risk events. Privacy-preserving identifiers are used for IP addresses, device fingerprints, and optional GPS coordinates.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Controller as "AdminComplianceController"
participant Service as "ComplianceService"
participant Repo as "Prisma Service"
participant Audit as "PrismaAuditLogger"
Client->>Controller : GET /v1/admin/compliance/qr-codes/ : publicCode/trace
Controller->>Service : getQrCodeTrace({publicCode, actorId})
Service->>Repo : fetch QR code, batches, products, sellers
Service->>Repo : fetch scan logs, risk events, audit logs
Service->>Audit : append COMPLIANCE_TRACE_VIEWED
Audit-->>Service : audit log entry
Service-->>Controller : enriched trace timeline
Controller-->>Client : JSON response
```

**Diagram sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)

## Detailed Component Analysis

### Audit Logging Repository
The repository persists audit entries and supports:
- Create: insert a new audit log with actor, action, entity, before/after snapshots, reason, metadata, and timestamp
- Read: list all entries ordered by creation time, filter by entity, filter by actor, and fetch by ID

```mermaid
classDiagram
class PrismaAuditLogRepository {
+create(input) AuditLogEntry
+findMany() AuditLogEntry[]
+findByEntity(entityType, entityId) AuditLogEntry[]
+findByActor(actorId) AuditLogEntry[]
+findById(id) AuditLogEntry?
}
class PrismaService {
+auditLog
+qrBatch
+qrCode
+printJob
+scanLog
+scanRiskEvent
}
PrismaAuditLogRepository --> PrismaService : "uses"
```

**Diagram sources**
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)

**Section sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)

### Audit Logger Wiring (QR Core)
The QR core module wires an AuditLogger implementation:
- In production, a Prisma-backed logger writes to the audit log repository
- In memory mode, an in-memory logger is used for testing

```mermaid
classDiagram
class QrCoreModule {
+providers : AUDIT_LOGGER
}
class PrismaAuditLogger {
+append(input) AuditLogEntry
}
class PrismaAuditLogRepository
class AuditLogger
QrCoreModule --> PrismaAuditLogger : "provides"
PrismaAuditLogger --> PrismaAuditLogRepository : "delegates"
AuditLogger <|.. PrismaAuditLogger : "implements"
```

**Diagram sources**
- [qr-core.module.ts:36-42](file://apps/api/src/modules/qr-core/qr-core.module.ts#L36-L42)
- [prisma-audit.logger.ts:6-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L6-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

**Section sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [prisma-audit.logger.ts:1-13](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L1-L13)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)

### Compliance Reporting APIs
Admin controllers expose endpoints to generate compliance timelines:
- Trace QR batches, print jobs, and QR codes
- Summarize seller and product QR lifecycles
- Return audit timelines enriched with status logs and risk events

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant Ctrl as "AdminComplianceController"
participant Svc as "ComplianceService"
participant DB as "Prisma Service"
Admin->>Ctrl : GET /v1/admin/compliance/sellers/ : sellerId/qr-summary
Ctrl->>Svc : getSellerQrSummary({sellerId, actorId})
Svc->>DB : query QR codes, batches, print jobs
Svc-->>Ctrl : summary metrics
Ctrl-->>Admin : JSON summary
```

**Diagram sources**
- [admin-compliance.controller.ts:37-51](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L37-L51)
- [compliance.service.ts:191-219](file://apps/api/src/modules/compliance/compliance.service.ts#L191-L219)

**Section sources**
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [compliance.service.ts:16-259](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L259)

### Privacy-Preserving Scan Logging
Scan logging captures verification events with privacy safeguards:
- IP address and device fingerprint are hashed before storage
- Optional GPS coordinates are stored with consent flag
- Risk events are recorded with deduplication keys and severity levels

```mermaid
flowchart TD
Start(["Scan Recorded"]) --> Sanitize["Sanitize Request Context"]
Sanitize --> HashIP["Hash IP Address"]
Sanitize --> HashFP["Hash Device Fingerprint"]
HashIP --> StoreScan["Persist Scan Log"]
HashFP --> StoreScan
StoreScan --> MaybeRisk{"Risk Detected?"}
MaybeRisk --> |Yes| Dedupe["Apply Deduplication Key"]
Dedupe --> StoreRisk["Persist Risk Event"]
MaybeRisk --> |No| End(["Done"])
StoreRisk --> End
```

**Diagram sources**
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)

**Section sources**
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

### Moderation Decisions and KYC Events
Moderation and KYC services emit audit events for lifecycle transitions and administrative actions:
- AI screening, moderator/expert approvals/rejections, and status changes
- Seller registration, profile updates, KYC submission, and admin decisions

```mermaid
sequenceDiagram
participant Admin as "Admin"
participant Mod as "ModerationService"
participant Audit as "AuditLogger"
participant DB as "Prisma Service"
Admin->>Mod : Approve case
Mod->>DB : update product/modeation case
Mod->>Audit : append MODERATOR_DECISION
Audit-->>Mod : audit entry
Mod-->>Admin : updated case
```

**Diagram sources**
- [moderation.service.ts:117-138](file://apps/api/src/modules/moderation/moderation.service.ts#L117-L138)
- [moderation.service.ts:284-292](file://apps/api/src/modules/moderation/moderation.service.ts#L284-L292)
- [sellers.service.ts:238-277](file://apps/api/src/modules/sellers/sellers.service.ts#L238-L277)

**Section sources**
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)

### Relationship Between Audit Logs and Fraud Detection
Suspicious scanning activity triggers risk events that are persisted alongside scan logs. Compliance services can surface these risk events in timelines for review and alerting.

```mermaid
sequenceDiagram
participant Scanner as "Scanner"
participant ScanSvc as "ScanService"
participant Risk as "Risk Detector"
participant Repo as "ScanLogRepository"
participant Comp as "ComplianceService"
Scanner->>ScanSvc : recordVerifyScan(...)
ScanSvc->>Repo : append(scanLog)
ScanSvc->>Risk : evaluate scan
Risk->>ScanSvc : riskEvent(input)
ScanSvc->>Repo : appendRiskEvent(dedupeKey)
Comp->>Repo : fetch risk events for QR code
Comp-->>Scanner : enriched trace with risk events
```

**Diagram sources**
- [scan.service.ts:42-52](file://apps/api/src/modules/scan/scan.service.ts#L42-L52)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)
- [compliance.service.ts:151-155](file://apps/api/src/modules/compliance/compliance.service.ts#L151-L155)

**Section sources**
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)

## Dependency Analysis
The following diagram shows key dependencies among modules and infrastructure:

```mermaid
graph LR
QR["QrCoreModule"] --> AL["PrismaAuditLogger"]
AL --> AR["PrismaAuditLogRepository"]
AR --> PRISMA["PrismaService"]
COM["ComplianceService"] --> PRISMA
MOD["ModerationService"] --> PRISMA
SEL["SellersService"] --> PRISMA
SCN["ScanService"] --> SCNRepo["ScanLogRepository"]
SCNRepo --> PRISMA
COM --> AL
MOD --> AL
SEL --> AL
```

**Diagram sources**
- [qr-core.module.ts:36-42](file://apps/api/src/modules/qr-core/qr-core.module.ts#L36-L42)
- [prisma-audit.logger.ts:6-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L6-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)
- [compliance.service.ts:10-14](file://apps/api/src/modules/compliance/compliance.service.ts#L10-L14)
- [moderation.service.ts:12-17](file://apps/api/src/modules/moderation/moderation.service.ts#L12-L17)
- [sellers.service.ts:29-34](file://apps/api/src/modules/sellers/sellers.service.ts#L29-L34)
- [scan.service.ts:9-10](file://apps/api/src/modules/scan/scan.service.ts#L9-L10)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)

**Section sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [compliance.service.ts:1-402](file://apps/api/src/modules/compliance/compliance.service.ts#L1-L402)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

## Performance Considerations
- Audit log reads are ordered by creation time; ensure appropriate indexing on entity filters
- Compliance timelines aggregate across multiple entities; consider pagination and limit counts for large datasets
- Scan risk event deduplication relies on unique constraints; handle constraint errors gracefully
- Use of SHA-256 hashes for privacy does not replace data minimization; ensure minimal PII collection

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Not Found errors when tracing non-existent entities: verify IDs and permissions
- Unique constraint errors on risk events: deduplication keys prevent duplicates; query existing events before insertion
- Missing audit entries: confirm AuditLogger injection and that production mode uses PrismaAuditLogger

**Section sources**
- [compliance.service.ts:19-21](file://apps/api/src/modules/compliance/compliance.service.ts#L19-L21)
- [scan.repository.ts:173-185](file://apps/api/src/modules/scan/scan.repository.ts#L173-L185)

## Conclusion
The IVS Trust Platform implements a robust, append-only audit logging system integrated across moderation, KYC, scanning, and compliance reporting. Privacy-preserving identifiers protect user data while maintaining audit integrity. Compliance services enable comprehensive timelines combining audit logs, scan logs, and risk events, supporting internal reviews and external audits.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Compliance Reporting Capabilities
- QR batch trace: timeline of audit events, product/seller info, print jobs, and status counts
- Print job audit: lifecycle events filtered by status changes and pagination support
- QR code trace: scan summaries, risk events, and combined audit/timeline
- Seller/product QR summary: counts by status and activation metrics

**Section sources**
- [compliance.service.ts:16-125](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L125)
- [compliance.service.ts:127-249](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L249)

### Privacy Features in Scan Logging
- IP address and device fingerprint are hashed before storage
- GPS coordinates are optional and stored with consent flag
- Risk events include severity and deduplication keys

**Section sources**
- [scan.service.ts:26-32](file://apps/api/src/modules/scan/scan.service.ts#L26-L32)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)

### Regulatory Compliance Notes
- Append-only audit logs support immutability requirements
- Privacy-preserving identifiers align with data minimization principles
- Administrative controls restrict access to compliance endpoints
- Compliance timelines facilitate internal and external audits

[No sources needed since this section provides general guidance]