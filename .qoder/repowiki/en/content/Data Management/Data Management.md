# Data Management

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://prisma/schema.prisma)
- [20260523000000_harden_qr_core_baseline/migration.sql](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql)
- [prisma.service.ts](file://apps/api/src/infrastructure/prisma/prisma.service.ts)
- [prisma.module.ts](file://apps/api/src/infrastructure/prisma/prisma.module.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
- [prisma-audit.logger.ts](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts)
- [prisma-qr.repository.ts](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [project-admin-bootstrap.ts](file://prisma/project-admin-bootstrap.ts)
- [app.module.ts](file://apps/api/src/app.module.ts)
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
This document provides comprehensive data model documentation for the IVS Trust Platform database schema and data management systems. It covers all major entities (QR codes, products, sellers, moderation cases, scan events, and audit logs), their relationships, constraints, indexes, and Prisma ORM configuration. It also explains migration management, append-only audit logging, validation rules, business constraints, lifecycle management, retention, backups, performance tuning, and query optimization strategies.

## Project Structure
The data model is defined via Prisma’s declarative schema and evolved through PostgreSQL migrations. The API application integrates Prisma via a NestJS module and exposes repositories and services that encapsulate data access patterns. Audit logging is implemented as a dedicated module with a repository pattern and logger abstraction.

```mermaid
graph TB
subgraph "Prisma Layer"
Schema["Prisma Schema<br/>schema.prisma"]
Migs["PostgreSQL Migrations"]
end
subgraph "API Application"
AppModule["NestJS AppModule"]
PrismaModule["PrismaModule"]
PrismaService["PrismaService"]
AuditRepo["AuditLogRepository"]
QrRepo["PrismaQrRepository"]
ScanRepo["PrismaScanLogRepository"]
end
Schema --> Migs
AppModule --> PrismaModule
PrismaModule --> PrismaService
AppModule --> AuditRepo
AppModule --> QrRepo
AppModule --> ScanRepo
AuditRepo --> PrismaService
QrRepo --> PrismaService
ScanRepo --> PrismaService
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)

## Core Components
- Prisma ORM configuration: client generator and PostgreSQL datasource.
- Enumerations: KYC, Product, Moderation, QR, Print Batch, Print Job, Printer Device, Export Format, Order, Escrow, Fraud Case, Scan Risk Event, and Scan Risk Event Status.
- Entities: Users, Roles, Permissions, User Roles, Sessions, Sellers, Profiles, KYC Cases and Decisions, Documents, Products, SKUs, Batches, Serials, Documents and Images, Moderation Cases, Steps, Decisions, Comments, QR Batch Requests, QR Batches, QR Codes, Status Logs, Print Templates, Printer Devices, Print Jobs, Print Job Items, Print Export Files, Scan Logs, Scan Devices, Scan Locations, Scan Risk Events, Fraud Events, Fraud Rules, Fraud Cases, Orders, Order Items, Payments, Escrow States, Shipments, Affiliates, Referral Links, Affiliate Commissions, Audit Logs, Admin Action Logs, Webhook Events, Notifications.
- Indexes and constraints: Unique, composite, and partial indexes per entity; foreign keys enforced by Prisma relations and migration DDL.

**Section sources**
- [schema.prisma:1-148](file://prisma/schema.prisma#L1-L148)
- [schema.prisma:149-951](file://prisma/schema.prisma#L149-L951)
- [20260523000000_harden_qr_core_baseline/migration.sql:1-873](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L1-L873)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:1-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L1-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:1-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L1-L228)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L18)

## Architecture Overview
The data access architecture follows a layered approach:
- Prisma schema defines entities and relations.
- Migrations evolve the schema safely across releases.
- Repositories encapsulate CRUD and specialized queries.
- Services orchestrate business logic and coordinate repository operations.
- Audit logging is centralized and append-only.

```mermaid
classDiagram
class PrismaService {
+onModuleInit()
+onModuleDestroy()
}
class AuditLogRepository {
+create(input)
+findMany()
+findByEntity(type,id)
+findByActor(actorId)
+findById(id)
}
class PrismaAuditLogger {
+append(input)
}
class PrismaQrRepository {
+createBatch(input)
+findBatchById(id)
+updateBatchStatus(input)
+saveCode(input)
+findByPublicCode(code)
+findCodesByBatchId(id)
+updateStatus(input)
+appendStatusLog(input)
}
class PrismaScanLogRepository {
+append(input)
+countRecentByPublicCode(input)
+appendRiskEvent(input)
}
PrismaAuditLogger --> AuditLogRepository : "uses"
PrismaQrRepository --> PrismaService : "uses"
PrismaScanLogRepository --> PrismaService : "uses"
AuditLogRepository --> PrismaService : "uses"
```

**Diagram sources**
- [prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma-audit.logger.ts:1-13](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L1-L13)
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

## Detailed Component Analysis

### Database Schema and Entities
The schema defines a comprehensive trust ecosystem with strong typing via enums and rich indexing for performance. Key highlights:
- Identity and access: Users, Roles, Permissions, User Roles, Sessions.
- Business entities: Sellers, Profiles, KYC Cases and Decisions, Documents.
- Product catalog: Products, SKUs, Batches, Serials, Documents and Images.
- Moderation: Cases, Steps, Decisions, Comments.
- QR lifecycle: Batch Requests, Batches, Codes, Status Logs.
- Printing: Print Templates, Printer Devices, Print Jobs, Items, Export Files.
- Scanning and risk: Scan Logs, Devices, Locations, Risk Events.
- Fraud: Events, Rules, Cases.
- Commerce: Orders, Order Items, Payments, Escrow States, Shipments.
- Ecosystem: Affiliates, Referral Links, Affiliate Commissions.
- Audit and operations: Audit Logs, Admin Action Logs, Webhook Events, Notifications.

Primary and unique constraints are declared in Prisma and enforced by migration DDL. Composite indexes optimize frequent queries by status, timestamps, and entity references.

**Section sources**
- [schema.prisma:10-148](file://prisma/schema.prisma#L10-L148)
- [schema.prisma:149-951](file://prisma/schema.prisma#L149-L951)
- [20260523000000_harden_qr_core_baseline/migration.sql:28-873](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L28-L873)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:48-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L48-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:23-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L23-L228)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L18)

### Prisma ORM Configuration and Migration Management
- Generator: Prisma client provider configured.
- Datasource: PostgreSQL provider with DATABASE_URL from environment.
- Migration strategy:
  - Versioned migrations under prisma/migrations with descriptive filenames.
  - Baseline migration establishes core schema and enums.
  - Subsequent migrations add enums, alter tables, introduce new entities, and seed defaults where necessary.
  - Use of ALTER TYPE to add enum values safely across versions.
  - Seeding fallback records during migration to maintain referential integrity.
- Module integration:
  - PrismaModule provides a globally available PrismaService singleton.
  - PrismaService connects/disconnects on module lifecycle hooks, with opt-out via environment variable.

```mermaid
flowchart TD
Start(["Start"]) --> LoadEnv["Load DATABASE_URL"]
LoadEnv --> InitPrisma["Initialize PrismaClient"]
InitPrisma --> RunMigrations["Apply Migrations"]
RunMigrations --> VerifyEnums["Verify Enums and Types"]
VerifyEnums --> SeedDefaults["Seed Defaults if Needed"]
SeedDefaults --> Ready(["Ready"])
```

**Diagram sources**
- [schema.prisma:1-8](file://prisma/schema.prisma#L1-L8)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:12-47](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L12-L47)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:60-147](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L60-L147)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [prisma.service.ts:6-16](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L6-L16)

**Section sources**
- [schema.prisma:1-8](file://prisma/schema.prisma#L1-L8)
- [20260523000000_harden_qr_core_baseline/migration.sql:1-8](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L1-L8)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:1-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L1-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:1-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L1-L228)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [prisma.service.ts:1-18](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L1-L18)

### Append-Only Audit Logging System
- AuditLog entity captures actor, action, entity reference, before/after snapshots, reason, and metadata.
- AuditLogRepository provides create/find operations ordered by creation time.
- PrismaAuditLogger delegates to the repository to append entries.
- Project admin bootstrap writes audit logs for administrative actions with structured metadata.

```mermaid
sequenceDiagram
participant Caller as "Caller"
participant Logger as "PrismaAuditLogger"
participant Repo as "AuditLogRepository"
participant DB as "PrismaService"
Caller->>Logger : append(input)
Logger->>Repo : create(input)
Repo->>DB : auditLog.create({...})
DB-->>Repo : AuditLogEntry
Repo-->>Logger : AuditLogEntry
Logger-->>Caller : AuditLogEntry
```

**Diagram sources**
- [prisma-audit.logger.ts:6-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L6-L12)
- [audit-log.repository.ts:7-30](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L7-L30)
- [schema.prisma:882-899](file://prisma/schema.prisma#L882-L899)

**Section sources**
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma-audit.logger.ts:1-13](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L1-L13)
- [project-admin-bootstrap.ts:90-316](file://prisma/project-admin-bootstrap.ts#L90-L316)
- [schema.prisma:882-951](file://prisma/schema.prisma#L882-L951)

### QR Codes, Batches, and Status Tracking
- QR Batch Requests define requested quantities and optional serial lists.
- QR Batches track print batch state and anchoring.
- QR Codes store cryptographic tokens, hashes, status, product linkage, and activation/expiry.
- QR Status Logs capture transitions with actor and reason.
- Repository methods support batch creation, updates, code persistence, lookup by public code, batch scans, status updates, and status log appends.

```mermaid
erDiagram
QR_BATCH_REQUESTS {
uuid id PK
uuid seller_id
uuid product_id
uuid sku_id
uuid product_batch_id
int quantity
json serial_nos
enum status
json reasons
uuid qr_batch_id
string requested_by
string reviewed_by
timestamptz reviewed_at
}
QR_BATCHES {
uuid id PK
uuid seller_id
uuid product_id
uuid sku_id
int quantity
enum status
uuid anchor_id
}
QR_CODES {
uuid id PK
uuid batch_id
string public_code UK
string qr_token_hash UK
string product_hash
string payload_version
string hmac_kid
string signature
enum status
uuid product_id
uuid sku_id
uuid product_batch_id
string serial_no UK
uuid seller_id
timestamptz activated_at
timestamptz expires_at
}
QR_STATUS_LOGS {
uuid id PK
uuid qr_code_id FK
enum from_status
enum to_status
string reason
uuid actor_id
}
QR_BATCH_REQUESTS ||--o{ QR_CODES : "generates"
QR_BATCHES ||--o{ QR_CODES : "contains"
QR_CODES ||--o{ QR_STATUS_LOGS : "logs"
```

**Diagram sources**
- [schema.prisma:451-536](file://prisma/schema.prisma#L451-L536)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:123-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L123-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:148-179](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L148-L179)

**Section sources**
- [prisma-qr.repository.ts:16-147](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L16-L147)
- [schema.prisma:451-536](file://prisma/schema.prisma#L451-L536)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:123-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L123-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:148-179](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L148-L179)

### Scan Events and Risk Management
- ScanLog captures verification results, QR status, IP/device fingerprints, user agent, user ID, GPS consent, coordinates, and risk score.
- ScanRiskEvent associates risk findings to scan logs with deduplication via a unique key and status tracking.
- Repository supports appending scan logs, counting recent scans by public code, and appending risk events with conflict handling.

```mermaid
flowchart TD
A["Scan Request"] --> B["Compute ipHash"]
B --> C["Persist ScanLog"]
C --> D{"Risk Rule Triggered?"}
D -- Yes --> E["Append ScanRiskEvent (dedupeKey)"]
D -- No --> F["Complete"]
E --> G{"Unique Constraint?"}
G -- Yes --> H["Fetch Existing by dedupeKey"]
G -- No --> I["Throw Error"]
H --> J["Return Existing"]
I --> K["Propagate Error"]
J --> L["Complete"]
```

**Diagram sources**
- [scan.repository.ts:104-186](file://apps/api/src/modules/scan/scan.repository.ts#L104-L186)
- [schema.prisma:645-717](file://prisma/schema.prisma#L645-L717)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:10-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L10-L18)

**Section sources**
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [schema.prisma:645-717](file://prisma/schema.prisma#L645-L717)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:10-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L10-L18)

### Moderation Cases and Workflow
- ModerationCase tracks entity scope, status, priority, and assignments.
- ModerationStep represents individual workflow steps with status and completion timestamps.
- ModerationDecision captures decisions with author and rationale.
- ModerationComment stores internal/external comments with visibility controls.

```mermaid
erDiagram
MODERATION_CASES {
uuid id PK
string entity_type
uuid entity_id
enum status
int priority
uuid opened_by
uuid assigned_to
}
MODERATION_STEPS {
uuid id PK
uuid case_id FK
string step_code
enum status
uuid assigned_to
timestamptz completed_at
}
MODERATION_DECISIONS {
uuid id PK
uuid case_id FK
string decision
string reason
uuid decided_by
timestamptz decided_at
}
MODERATION_COMMENTS {
uuid id PK
uuid case_id FK
uuid author_id
string body
string visibility
}
MODERATION_CASES ||--o{ MODERATION_STEPS : "has"
MODERATION_CASES ||--o{ MODERATION_DECISIONS : "has"
MODERATION_CASES ||--o{ MODERATION_COMMENTS : "has"
```

**Diagram sources**
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)

**Section sources**
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)

### Commerce and Financial Entities
- Orders, Order Items, Payments, Escrow States, and Shipments form the commerce backbone.
- Decimals are used for currency amounts with appropriate precision.
- Indexes on buyer, seller, and status enable efficient reporting and reconciliation.

```mermaid
erDiagram
ORDERS {
uuid id PK
uuid buyer_user_id
uuid seller_id
enum status
string currency
decimal total_amount
}
ORDER_ITEMS {
uuid id PK
uuid order_id FK
uuid product_id
uuid sku_id
int quantity
decimal unit_price
}
PAYMENTS {
uuid id PK
uuid order_id FK
string provider
string provider_ref
enum status
decimal amount
string currency
timestamptz paid_at
}
ESCROW_STATES {
uuid id PK
uuid order_id UK
enum status
decimal held_amount
timestamptz released_at
}
SHIPMENTS {
uuid id PK
uuid order_id FK
string logistics_provider
string tracking_number
string status
timestamptz shipped_at
timestamptz delivered_at
}
ORDERS ||--o{ ORDER_ITEMS : "contains"
ORDERS ||--|| PAYMENTS : "payment_for"
ORDERS ||--|| ESCROW_STATES : "escrow_for"
ORDERS ||--o{ SHIPMENTS : "ships_via"
```

**Diagram sources**
- [schema.prisma:762-838](file://prisma/schema.prisma#L762-L838)

**Section sources**
- [schema.prisma:762-838](file://prisma/schema.prisma#L762-L838)

### Data Validation Rules and Business Constraints
- Unique constraints: emails, phones, roles/permissions codes, seller/product codes, QR public code/token hash/serial, print job code, template code, printer device code, webhook event provider+eventId, affiliate/referral codes.
- Enumerations enforce discrete states for KYC, Product, Moderation, QR, Print Job, Printer Device, Fraud Case, and Scan Risk Event.
- Numeric precision: Decimals for currency and GPS coordinates with fixed scale.
- Timestamps: Created/updated at with automatic defaults; activation/expiry fields for QR lifecycle.
- JSON fields store flexible metadata; snapshots captured in audit logs.

**Section sources**
- [schema.prisma:10-148](file://prisma/schema.prisma#L10-L148)
- [20260523000000_harden_qr_core_baseline/migration.sql:615-800](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L615-L800)

### Sample Data Examples
- Users: id, firebaseUid, email, phone, displayName, passwordHash, status, metadata, timestamps.
- Sellers: id, ownerUserId, code, displayName, status, metadata, timestamps.
- Products: id, sellerId, code, name, brand, category, description, publicRef, version, status, metadata, timestamps.
- QR Codes: id, batchId, publicCode, qrTokenHash, productHash, payloadVersion, hmacKid, signature, status, productId, skuId, productBatchId, serialNo, sellerId, activatedAt, expiresAt, metadata, timestamps.
- Scan Logs: id, qrCodeId, publicCode, result, qrStatus, ipAddress, ipHash, deviceFingerprintHash, userAgent, userId, gpsConsent, latitude, longitude, riskScore, metadata, createdAt.
- Audit Logs: id, actorId, action, entityType, entityId, before, after, reason, metadata, createdAt.

These examples illustrate the structure and cardinality of entities. Use the repository methods to construct and persist records following the defined constraints.

**Section sources**
- [schema.prisma:149-951](file://prisma/schema.prisma#L149-L951)
- [prisma-qr.repository.ts:72-100](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L72-L100)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [audit-log.repository.ts:7-30](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L7-L30)

### Data Access Patterns
- Repository pattern: Encapsulates Prisma operations behind typed interfaces.
- Typed enums: Ensures correctness across statuses and export formats.
- Hashing: Token hashing for secure indexing and privacy-preserving lookups.
- Deduplication: Unique constraints and repository-level conflict handling for risk events.
- Transactions: Bootstrap scripts use transactions to ensure atomicity.

**Section sources**
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)
- [project-admin-bootstrap.ts:90-104](file://prisma/project-admin-bootstrap.ts#L90-L104)

### Data Lifecycle Management, Retention, and Backup Strategies
- Lifecycle:
  - QR lifecycle: Batch creation → Activation → Status transitions → Expiry/Recall.
  - Moderation lifecycle: Open → Review → Decision → Closure.
  - Scan lifecycle: Append logs → Risk detection → Resolution.
  - Commerce lifecycle: Draft → Payment → Fulfillment → Shipment → Escrow release/refund.
- Retention:
  - Consider implementing time-based retention policies for scan logs, webhook events, notifications, and audit logs aligned with compliance needs.
  - Archive or purge historical data per policy while preserving referential integrity.
- Backups:
  - Use managed PostgreSQL backups for point-in-time recovery.
  - Maintain offsite backups and validate restore procedures regularly.
  - Coordinate schema changes with maintenance windows to minimize downtime.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The application composes multiple modules around a central Prisma service. Repositories depend on PrismaService for persistence. Audit logging is decoupled via interfaces and implemented by repositories and loggers.

```mermaid
graph LR
AppModule["AppModule"] --> PrismaModule["PrismaModule"]
AppModule --> AuditLogModule["AuditLogModule"]
AppModule --> QrCoreModule["QrCoreModule"]
AppModule --> ScanModule["ScanModule"]
PrismaModule --> PrismaService["PrismaService"]
AuditLogModule --> AuditRepo["AuditLogRepository"]
QrCoreModule --> QrRepo["PrismaQrRepository"]
ScanModule --> ScanRepo["PrismaScanLogRepository"]
AuditRepo --> PrismaService
QrRepo --> PrismaService
ScanRepo --> PrismaService
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [prisma.module.ts:1-10](file://apps/api/src/infrastructure/prisma/prisma.module.ts#L1-L10)

## Performance Considerations
- Indexing strategy:
  - Composite indexes on (entity_type, entity_id) for audit, moderation, fraud, and scan risk entities.
  - Status-based indexes for quick filtering (e.g., QR status, print job status, order status).
  - Timestamp indexes for chronological queries (scan logs, audit logs).
  - Hash indexes for IP/device fingerprinting to accelerate deduplication and anomaly detection.
- Query optimization:
  - Prefer indexed lookups (publicCode, serialNo, qr_token_hash) for verification workflows.
  - Use range filters on createdAt for time-series analytics.
  - Limit projections to required fields to reduce payload sizes.
- Data types:
  - Use decimals for currency and GPS coordinates to avoid floating-point errors.
  - Use JSONB for flexible metadata while keeping queries selective.
- Concurrency:
  - Leverage Prisma’s connection pooling and NestJS lifecycle hooks for controlled connect/disconnect behavior.

**Section sources**
- [20260523000000_harden_qr_core_baseline/migration.sql:615-800](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L615-L800)
- [schema.prisma:645-717](file://prisma/schema.prisma#L645-L717)

## Troubleshooting Guide
- Connection issues:
  - Ensure DATABASE_URL is set and reachable; PrismaService skips connection when SKIP_PRISMA_CONNECT is true.
- Migration conflicts:
  - Apply migrations sequentially; handle enum additions carefully using ALTER TYPE.
  - For unique constraint violations on risk events, catch and retry by fetching existing record by dedupeKey.
- Audit logging failures:
  - Confirm repository is injected and connected; verify audit log entries are appended with proper actor/action/entity references.
- Bootstrap errors:
  - Project admin bootstrap validates uniqueness of email/Firebase UID mapping and role sets; adjust approvals accordingly.

**Section sources**
- [prisma.service.ts:6-16](file://apps/api/src/infrastructure/prisma/prisma.service.ts#L6-L16)
- [scan.repository.ts:173-185](file://apps/api/src/modules/scan/scan.repository.ts#L173-L185)
- [project-admin-bootstrap.ts:123-190](file://prisma/project-admin-bootstrap.ts#L123-L190)

## Conclusion
The IVS Trust Platform employs a robust, schema-driven data model with Prisma and PostgreSQL. The design emphasizes auditability, traceability, and operational resilience through append-only logs, strict enums, and targeted indexes. Migration-driven evolution ensures backward compatibility and extensibility. By adhering to the documented constraints, access patterns, and performance guidelines, teams can maintain a scalable and secure data platform.

## Appendices

### Appendix A: Entity Relationship Overview
```mermaid
erDiagram
USERS ||--o{ SESSIONS : "authenticated_by"
USERS ||--o{ AUDIT_LOGS : "actors"
USERS ||--o{ ADMIN_ACTION_LOGS : "admins"
USERS ||--o{ WEBHOOK_EVENTS : "receivers"
USERS ||--o{ NOTIFICATIONS : "receives"
USERS ||--o{ AFFILIATES : "owns"
USERS ||--o{ SELLERS : "owns"
SELLERS ||--o{ SELLER_PROFILES : "has"
SELLERS ||--o{ SELLER_KYC_CASES : "submits"
SELLERS ||--o{ PRODUCTS : "lists"
SELLERS ||--o{ ORDERS : "sells_to"
SELLERS ||--o{ QRBATCHES : "creates"
SELLERS ||--o{ PRINT_JOBS : "requests"
PRODUCTS ||--o{ PRODUCT_SKUS : "has"
PRODUCTS ||--o{ PRODUCT_BATCHES : "produces"
PRODUCTS ||--o{ PRODUCT_DOCUMENTS : "attaches"
PRODUCTS ||--o{ PRODUCT_IMAGES : "shows"
PRODUCTS ||--o{ ORDERS : "ordered_in"
PRODUCTS ||--o{ MODERATION_CASES : "referenced_by"
PRODUCT_SKUS ||--o{ PRODUCT_SERIALS : "serializes"
PRODUCT_BATCHES ||--o{ PRODUCT_SERIALS : "contains"
PRODUCT_BATCHES ||--o{ QRBATCHES : "anchors"
PRODUCT_BATCHES ||--o{ PRINT_JOB_ITEMS : "included_in"
QRBATCHES ||--o{ QRBATCHREQUESTS : "requested_by"
QRBATCHES ||--o{ QRCODES : "generates"
QRBATCHES ||--o{ PRINT_JOBS : "initiates"
QRCODES ||--o{ QRSTATUSLOGS : "logs"
QRCODES ||--o{ SCANLOGS : "verified_by"
QRCODES ||--o{ SCAN_RISK_EVENTS : "triggers"
PRINT_TEMPLATES ||--o{ PRINT_JOBS : "applied_to"
PRINTER_DEVICES ||--o{ PRINT_JOBS : "operated_by"
PRINT_JOBS ||--o{ PRINT_JOB_ITEMS : "comprises"
PRINT_JOBS ||--o{ PRINT_EXPORT_FILES : "generates"
SCANLOGS ||--o{ SCAN_LOCATIONS : "geotagged_by"
SCANLOGS ||--o{ SCAN_RISK_EVENTS : "reports"
MODERATION_CASES ||--o{ MODERATION_STEPS : "executes"
MODERATION_CASES ||--o{ MODERATION_DECISIONS : "decides"
MODERATION_CASES ||--o{ MODERATION_COMMENTS : "commented_on"
FRAUD_EVENTS ||--o{ FRAUD_CASES : "triggers"
FRAUD_RULES ||--o{ FRAUD_EVENTS : "evaluates"
```

**Diagram sources**
- [schema.prisma:149-951](file://prisma/schema.prisma#L149-L951)