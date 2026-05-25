# Database Schema

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://prisma/schema.prisma)
- [20260523000000_harden_qr_core_baseline/migration.sql](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql)
- [product-lifecycle.ts](file://apps/api/src/modules/products/product-lifecycle.ts)
- [kyc-lifecycle.ts](file://apps/api/src/modules\sellers\kyc-lifecycle.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules\moderation\moderation-lifecycle.ts)
- [project-admin-bootstrap.ts](file://prisma/project-admin-bootstrap.ts)
- [seed-bootstrap.ts](file://prisma/seed-bootstrap.ts)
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
This document describes the IVS Trust Platform database schema built with Prisma ORM and PostgreSQL. It covers all major entities, their relationships, indexes, constraints, and the append-only logging patterns used across the system. The schema supports:
- Users and RBAC
- Sellers and KYC workflow
- Products, SKUs, batches, and serials
- Moderation lifecycle
- QR code lifecycle and printing pipeline
- Comprehensive scanning, risk events, and fraud detection
- Audit trails and administrative actions

The schema uses UUID-based primary keys and enums for status management across entities. Migration files show the evolution of the schema across phases.

## Project Structure
The database schema is defined in Prisma and materialized via SQL migrations. The Prisma schema enumerates all models, indexes, and constraints. Migrations capture the historical evolution of the schema.

```mermaid
graph TB
subgraph "Prisma Layer"
PRISMA["schema.prisma"]
end
subgraph "Migrations"
M1["20260523000000_harden_qr_core_baseline/migration.sql"]
M2["20260523053122_phase_2_kyc_product_moderation/migration.sql"]
M3["20260523090000_phase_3_qr_printing_admin_compliance/migration.sql"]
M4["20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql"]
end
DB["PostgreSQL"]
PRISMA --> M1 --> M2 --> M3 --> M4 --> DB
```

**Diagram sources**
- [schema.prisma:1-951](file://prisma/schema.prisma#L1-L951)
- [20260523000000_harden_qr_core_baseline/migration.sql:1-873](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L1-L873)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:1-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L1-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:1-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L1-L228)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L18)

**Section sources**
- [schema.prisma:1-951](file://prisma/schema.prisma#L1-L951)
- [20260523000000_harden_qr_core_baseline/migration.sql:1-873](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L1-L873)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:1-171](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L1-L171)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:1-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L1-L228)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-18](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L18)

## Core Components
- Prisma ORM configuration with PostgreSQL provider and UUID-based primary keys
- Enumerations for status management across domains (KYC, Product, Moderation, QR, Print, Order, Escrow, Fraud, Risk Event, Printer Device, Export Format)
- Append-only logging tables for audit, admin actions, scan logs, QR status logs, risk events, and fraud events
- Hierarchical product model: products → skus → batches → serials
- QR lifecycle: qr_batch_requests → qr_batches → qr_codes with qr_status_logs
- Printing pipeline: print_templates → print_jobs → print_job_items with print_export_files
- Moderation system: moderation_cases → moderation_steps → moderation_decisions with moderation_comments
- Sellers and KYC: seller_kyc_cases → seller_kyc_decisions with seller_documents and seller_profiles
- Orders, payments, escrow, shipments, and affiliate programs

**Section sources**
- [schema.prisma:1-951](file://prisma/schema.prisma#L1-L951)

## Architecture Overview
The system follows a layered architecture:
- Application services interact with Prisma repositories
- Prisma generates TypeScript clients from schema.prisma
- Migrations evolve the PostgreSQL schema over time
- Append-only logging ensures immutable audit trails

```mermaid
graph TB
subgraph "Application Services"
USERS["Users Module"]
SELLERS["Sellers Module"]
PRODUCTS["Products Module"]
MOD["Moderation Module"]
QR["QR Core Module"]
PRINT["QR Printing Module"]
SCAN["Scan Module"]
FRAUD["Fraud Module"]
AUDIT["Audit Log Module"]
end
subgraph "Prisma ORM"
SCHEMA["schema.prisma"]
CLIENT["Prisma Client"]
end
subgraph "PostgreSQL"
ENTITIES["Entities & Enums"]
IDX["Indexes & Constraints"]
end
USERS --> CLIENT
SELLERS --> CLIENT
PRODUCTS --> CLIENT
MOD --> CLIENT
QR --> CLIENT
PRINT --> CLIENT
SCAN --> CLIENT
FRAUD --> CLIENT
AUDIT --> CLIENT
CLIENT --> ENTITIES
ENTITIES --> IDX
```

**Diagram sources**
- [schema.prisma:1-951](file://prisma/schema.prisma#L1-L951)

## Detailed Component Analysis

### Prisma ORM Configuration and Provider
- Provider: PostgreSQL
- Generator: Prisma Client JS
- Primary keys: UUID default on all models
- Timestamps: createdAt/updatedAt mapped for most entities
- JSON fields: metadata and structured payloads stored as JSONB

**Section sources**
- [schema.prisma:1-9](file://prisma/schema.prisma#L1-L9)

### Enumerations and Status Management
- KYC statuses: DRAFT, SUBMITTED, IN_REVIEW, AUTO_CHECKING, NEED_MORE_INFO, MANUAL_REVIEW, APPROVED, REJECTED, SUSPENDED, EXPIRED
- Product statuses: DRAFT, PENDING_REVIEW, SUBMITTED, AI_REVIEWING, MODERATOR_REVIEWING, EXPERT_REVIEWING, APPROVED, REJECTED, NEED_MORE_INFO, ACTIVE, SUSPENDED, LOCKED, ARCHIVED
- Moderation statuses: OPEN, IN_REVIEW, NEEDS_MORE_INFO, APPROVED, SELLER_SUBMIT, AI_SCREENING, MODERATOR_REVIEW, EXPERT_REVIEW, APPROVED_FOR_QR, QR_ALLOWED, NEED_MORE_INFO, REJECTED, CLOSED
- QR batch request statuses: PENDING_ADMIN_APPROVAL, APPROVED, REJECTED, QR_BATCH_CREATED
- QR statuses: CREATED, PENDING_PRINT, PRINTED, ACTIVATED, GENUINE, SUSPECT, INVALID, VOIDED, EXPIRED, LOCKED, RECALLED
- Print batch statuses: CREATED, PENDING_PRINT, PRINTING, PRINTED, PARTIALLY_PRINTED, FAILED, VOIDED
- Print job statuses: DRAFT, SUBMITTED, APPROVED, EXPORTING, EXPORTED, PRINTING, PRINTED, ACTIVATION_PENDING, ACTIVATED, FAILED, CANCELLED, VOIDED
- Printer device statuses: ACTIVE, INACTIVE, MAINTENANCE, REVOKED
- Print export formats: CSV, JSON, PDF_MANIFEST, PNG_ZIP, SVG_ZIP
- Order statuses: DRAFT, PENDING_PAYMENT, PAID, FULFILLING, SHIPPED, DELIVERED, CANCELLED, REFUNDED
- Escrow statuses: NOT_REQUIRED, HELD, RELEASED, DISPUTED, REFUNDED
- Fraud case statuses: OPEN, INVESTIGATING, CONFIRMED, DISMISSED, CLOSED
- Scan risk event statuses: OPEN, RESOLVED, DISMISSED

These enums are defined in the Prisma schema and represented as PostgreSQL ENUM types in migrations.

**Section sources**
- [schema.prisma:10-147](file://prisma/schema.prisma#L10-L147)
- [20260523000000_harden_qr_core_baseline/migration.sql:4-26](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L4-L26)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:1-46](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L1-L46)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:1-21](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L1-L21)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-2](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L2)

### Users and RBAC
- User: UUID primary key, optional Firebase UID, unique email, optional phone, display name, password hash, status, JSON metadata, timestamps
- Role: code uniqueness, name/description
- Permission: code uniqueness, name/description
- UserRole: composite unique(userId, roleId), indexes on userId and roleId
- Session: token hash unique, IP/user agent, expiry, revocation, timestamps

Indexes and constraints:
- Unique indexes: users.email, users.phone, roles.code, permissions.code, sessions.token_hash
- Composite unique: user_roles.user_id, role_id
- Indexes: user_roles.userId, user_roles.roleId, sessions.userId

**Section sources**
- [schema.prisma:149-210](file://prisma/schema.prisma#L149-L210)
- [20260523000000_harden_qr_core_baseline/migration.sql:28-120](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L28-L120)
- [20260523000000_harden_qr_core_baseline/migration.sql:615-634](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L615-L634)

### Sellers and KYC Workflow
- Seller: owner user, code uniqueness, display name, status, JSON metadata, timestamps
- SellerProfile: one-to-one with seller, optional type, legal info, country, address, contact, metadata
- SellerKycCase: belongs to seller, status enum, submission/review timestamps, reviewer, decision note, provider reference, risk score, metadata
- SellerKycDecision: decision log for KYC case, from/to status, decision text, reason, actor, metadata
- SellerDocument: documents uploaded for KYC, typed, storage key, checksum, status, metadata

Indexes and constraints:
- Unique: sellers.code, seller_profiles.seller_id
- Indexes: seller_kyc_cases.seller_id, seller_kyc_cases.status, seller_documents.seller_id, seller_documents.kyc_case_id

**Section sources**
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)
- [20260523000000_harden_qr_core_baseline/migration.sql:91-152](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L91-L152)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:66-93](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L66-L93)

### Product Hierarchy
- Product: seller association, code uniqueness, name/brand/category/description/public ref, version, status enum, metadata, timestamps
- ProductSku: product association, sku_code uniqueness, name/attributes, status, timestamps
- ProductBatch: product/sku associations, batch_code uniqueness, quantity, usesSerials flag, status, produced/expires timestamps, metadata
- ProductSerial: product/sku/batch associations, unique(serialNo per batch), status, metadata, timestamps
- ProductDocument: product association, typed, storage key, checksum, metadata
- ProductImage: product association, storage key, checksum, sort order, metadata

Indexes and constraints:
- Unique: products.code, product_skus.sku_code, product_batches.batch_code
- Unique composite: product_serials(batch_id, serial_no)
- Indexes: products.seller_id, products.status, product_skus.product_id, product_batches.product_id, product_batches.sku_id, product_serials.product_id, product_serials.sku_id

**Section sources**
- [schema.prisma:295-391](file://prisma/schema.prisma#L295-L391)
- [20260523000000_harden_qr_core_baseline/migration.sql:154-211](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L154-L211)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:81-107](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L81-L107)

### Moderation System
- ModerationCase: entity_type/entity_id composite, status enum, priority, opened/assigned, metadata, timestamps
- ModerationStep: case association, step code, status, assignee, completion timestamp, metadata
- ModerationDecision: case association, decision text/reason, decidedBy/At, metadata
- ModerationComment: case association, author, body, visibility, metadata

Indexes and constraints:
- Indexes: moderation_cases.entity_type/entity_id, moderation_cases.status, moderation_steps.case_id, moderation_decisions.case_id, moderation_comments.case_id

**Section sources**
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:109-120](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L109-L120)

### QR Code Lifecycle
- QrBatchRequest: seller/product/sku/batch associations, quantity, serial numbers JSON, status enum, reasons, qrBatchId, requester/reviewer timestamps, metadata
- QrBatch: seller/product associations, quantity, status enum, anchorId, metadata
- QrCode: batch association, publicCode/qrTokenHash uniqueness, productHash/payloadVersion/HMAC kid/signature, status enum, product/sku/batch/serial associations, activation/expiry timestamps, metadata
- QrStatusLog: qrCode association, from/to status, reason, actor, metadata

Indexes and constraints:
- Unique: qr_codes.public_code, qr_codes.qr_token_hash, qr_codes.serial_no
- Indexes: qr_codes.batch_id, qr_codes.status, qr_codes.seller_id, qr_codes.product_id, qr_status_logs.qr_code_id, qr_status_logs.to_status

**Section sources**
- [schema.prisma:451-536](file://prisma/schema.prisma#L451-L536)
- [20260523000000_harden_qr_core_baseline/migration.sql:257-310](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L257-L310)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:122-142](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L122-L142)

### Printing System
- PrintTemplate: code uniqueness, name/description, dimensions/DPI/format, layout JSON, status, timestamps
- PrinterDevice: code uniqueness, name/provider/model/status/location, metadata JSON, timestamps
- PrintJob: jobCode uniqueness, qrBatch/product/seller/template/printerDevice associations, status enum, quantity, approvals/timestamps, failure reason, metadata
- PrintJobItem: unique(printJobId, qrCodeId), qrCode/publicCode/serialNo, status, printedAt, metadata
- PrintExportFile: printJob association, format, storageKey/checksum/fileSize, generation metadata, timestamps

Indexes and constraints:
- Unique: print_templates.code, printer_devices.code, qr_print_jobs.job_code
- Indexes: print_templates.status, printer_devices.status, qr_print_jobs.qr_batch_id, qr_print_jobs.status, print_job_items.print_job_id, print_job_items.qr_code_id, print_job_items.status, print_export_files.print_job_id, print_export_files.format

**Section sources**
- [schema.prisma:538-643](file://prisma/schema.prisma#L538-L643)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:23-179](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L23-L179)

### Scanning, Risk Events, and Fraud
- ScanLog: qrCode/publicCode/result, qrStatus, IP/device fingerprint/userAgent, userId, GPS consent/lat/lng, riskScore, metadata, timestamps
- ScanDevice: deviceHash uniqueness, first/last seen counts, metadata
- ScanLocation: scanLog association, country/region/city/lat/lng/precision
- ScanRiskEvent: scanLog association, qrCode reference, ruleCode/severity/message, dedupeKey uniqueness, status enum, resolution fields, timestamps
- FraudEvent: entityType/entityId/eventType/severity, metadata, timestamps
- FraudRule: code uniqueness, name/enabled/severity/config, timestamps
- FraudCase: entityType/entityId/status enum/severity/assignee/resolution, metadata, timestamps

Indexes and constraints:
- Unique: scan_devices.device_hash, scan_risk_events.dedupe_key
- Indexes: scan_logs.qr_code_id, scan_logs.public_code, scan_logs.created_at, scan_logs.ip_hash, scan_logs.device_fingerprint_hash, scan_risk_events.scan_log_id, scan_risk_events.qr_code_id/created_at, fraud_events.entity_type/entity_id, fraud_cases.status

**Section sources**
- [schema.prisma:645-760](file://prisma/schema.prisma#L645-L760)
- [20260523000000_harden_qr_core_baseline/migration.sql:328-390](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L328-L390)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-17](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L17)

### Orders, Payments, Escrow, Shipments, Affiliates
- Order: buyerUser/seller associations, status enum, currency/amount, metadata, timestamps
- OrderItem: order/product/sku associations, quantity/unitPrice, metadata
- Payment: order association, provider/providerRef/status, amount/currency/paidAt, metadata
- EscrowState: order association, status enum, heldAmount, releasedAt, metadata
- Shipment: order association, logistics/tracking, status, shipped/delivered timestamps, metadata
- Affiliate: user association, code uniqueness, status, metadata, timestamps
- ReferralLink: affiliate association, code/targetUrl, metadata, timestamps
- AffiliateCommission: affiliate/order associations, amount/currency/status, metadata, timestamps

Indexes and constraints:
- Indexes: orders.buyer_user_id, orders.seller_id, orders.status, order_items.order_id, payments.order_id, payments.status, escrow_states.order_id, shipments.order_id, affiliates.user_id, referral_links.affiliate_id, affiliate_commissions.affiliate_id, affiliate_commissions.order_id

**Section sources**
- [schema.prisma:762-950](file://prisma/schema.prisma#L762-L950)
- [20260523000000_harden_qr_core_baseline/migration.sql:435-550](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L435-L550)

### Audit and Administrative Actions
- AuditLog: actor/action/entityType/entityId/before/after/reason/metadata, timestamps; indexed by entityType/entityId and actor
- AdminActionLog: adminUserId/action/entityType/entityId/IP/userAgent/metadata, timestamps; indexed by adminUserId and entityType/entityId
- WebhookEvent: provider/eventType/eventId/payloadHash/status/received/processed, metadata; unique(provider,eventId), indexes(status)
- Notification: user/seller/channel/title/body/status, sentAt, timestamps; indexed by user/seller/status

**Section sources**
- [schema.prisma:882-950](file://prisma/schema.prisma#L882-L950)
- [20260523000000_harden_qr_core_baseline/migration.sql:552-613](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L552-L613)

### Append-only Logging Pattern
The system employs append-only logging across:
- AuditLog: immutable record of changes with before/after snapshots
- AdminActionLog: administrative actions with IP/userAgent
- ScanLog: every verification attempt with geolocation and risk scoring
- QrStatusLog: every QR status change with reason/actor
- ScanRiskEvent: risk detections with resolution lifecycle
- FraudEvent/FraudCase: fraud incident records and case lifecycle

This pattern enables:
- Forensic readiness
- Compliance reporting
- Trend analysis over time
- Non-repudiation of actions

**Section sources**
- [schema.prisma:645-760](file://prisma/schema.prisma#L645-L760)
- [schema.prisma:882-950](file://prisma/schema.prisma#L882-L950)

### Status Transition Workflows
- Product status transitions are enforced in the application layer
- KYC status transitions are enforced in the application layer
- Moderation status transitions are enforced in the application layer

These enforce business rules and prevent invalid state changes.

**Section sources**
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules\sellers\kyc-lifecycle.ts#L1-L25)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules\moderation\moderation-lifecycle.ts#L1-L32)

### Sample Data Examples
Below are representative row samples for key entities. These illustrate typical values and relationships without exposing sensitive data.

- User
  - id: UUID
  - firebaseUid: Optional UUID string
  - email: unique@example.com
  - phone: Optional unique phone number
  - displayName: John Doe
  - status: ACTIVE
  - metadata: JSON with profile preferences

- Seller
  - id: UUID
  - ownerUserId: UUID (nullable)
  - code: SELLER-ABC123
  - displayName: ABC Retailer
  - status: ACTIVE
  - metadata: JSON with business info

- Product
  - id: UUID
  - sellerId: UUID
  - code: PROD-LAPTOP-X1
  - name: Laptop X1
  - brand: TechBrand
  - category: Electronics
  - publicRef: PUB-REF-456
  - version: 1
  - status: ACTIVE
  - metadata: JSON with specs

- ProductSku
  - id: UUID
  - productId: UUID
  - skuCode: SKU-LAPTOP-X1-GOLD
  - name: Gold variant
  - attributes: JSON with color/storage
  - status: ACTIVE

- ProductBatch
  - id: UUID
  - productId: UUID
  - skuId: UUID
  - batchCode: BATCH-2025-LAPTOP-X1-001
  - quantity: 1000
  - usesSerials: true
  - status: ACTIVE
  - producedAt: 2025-01-01T00:00:00Z
  - expiresAt: 2026-01-01T00:00:00Z
  - metadata: JSON with logistics

- ProductSerial
  - id: UUID
  - productId: UUID
  - skuId: UUID
  - batchId: UUID
  - serialNo: SN-123456789
  - status: CREATED
  - metadata: JSON with provisioning

- QrCode
  - id: UUID
  - batchId: Optional UUID
  - publicCode: QR-PUBLIC-ABC123
  - qrTokenHash: Hashed token
  - productHash: Hash of product metadata
  - payloadVersion: 1
  - hmacKid: Key identifier
  - signature: Signature bytes
  - status: ACTIVATED
  - productId: UUID
  - skuId: UUID
  - productBatchId: UUID
  - serialNo: Unique serial
  - sellerId: UUID
  - activatedAt: 2025-01-10T12:00:00Z
  - expiresAt: 2026-01-10T12:00:00Z
  - metadata: JSON with issuance

- QrStatusLog
  - id: UUID
  - qrCodeId: UUID
  - fromStatus: PRINTED
  - toStatus: ACTIVATED
  - reason: Activation
  - actorId: Optional UUID
  - metadata: JSON with operator notes

- PrintJob
  - id: UUID
  - jobCode: PJ-2025-001
  - qrBatchId: UUID
  - productId: UUID
  - sellerId: UUID
  - templateId: UUID
  - printerDeviceId: Optional UUID
  - status: PRINTED
  - quantity: 100
  - requestedBy: UUID
  - approvedBy: Optional UUID
  - approvedAt: 2025-01-10T10:00:00Z
  - exportedAt: 2025-01-10T11:00:00Z
  - printedAt: 2025-01-10T12:00:00Z
  - activatedAt: 2025-01-10T13:00:00Z
  - failureReason: Optional reason
  - metadataJson: JSON with print config

- ScanLog
  - id: UUID
  - qrCodeId: Optional UUID
  - publicCode: Optional QR code
  - result: VERIFIED
  - qrStatus: GENUINE
  - ipHash: Hashed IP
  - deviceFingerprintHash: Hashed device
  - userAgent: Client UA
  - userId: Optional UUID
  - gpsConsent: false
  - latitude: Optional decimal
  - longitude: Optional decimal
  - riskScore: Optional integer
  - metadata: JSON with device info

- ScanRiskEvent
  - id: UUID
  - scanLogId: UUID
  - qrCodeId: Optional UUID
  - ruleCode: RULE-CLONE-DETECTION
  - severity: HIGH
  - message: Duplicate scan detected
  - dedupeKey: Unique key
  - status: OPEN
  - resolvedAt: Optional timestamp
  - resolvedById: Optional UUID
  - resolutionNote: Optional note
  - createdAt: 2025-01-10T12:05:00Z

- FraudEvent
  - id: UUID
  - entityType: qr_code
  - entityId: UUID
  - eventType: CLONE_ATTEMPT
  - severity: HIGH
  - metadata: JSON with evidence
  - createdAt: 2025-01-10T12:05:00Z

- FraudCase
  - id: UUID
  - entityType: qr_code
  - entityId: UUID
  - status: INVESTIGATING
  - severity: HIGH
  - assignedTo: Optional UUID
  - resolution: Pending review
  - metadata: JSON with findings
  - createdAt: 2025-01-10T12:05:00Z
  - updatedAt: 2025-01-10T12:10:00Z

- AuditLog
  - id: UUID
  - actorId: Optional UUID
  - action: UPDATE
  - entityType: qr_code
  - entityId: UUID
  - before: JSON snapshot
  - after: JSON snapshot
  - reason: Batch activation
  - metadata: JSON with context
  - createdAt: 2025-01-10T13:00:00Z

**Section sources**
- [schema.prisma:149-950](file://prisma/schema.prisma#L149-L950)

## Dependency Analysis
The following diagram shows key entity relationships and foreign keys inferred from the schema and migrations.

```mermaid
erDiagram
USERS ||--o{ USER_ROLES : "has"
ROLES ||--o{ USER_ROLES : "assigned"
USERS ||--o{ SESSIONS : "authenticated"
USERS ||--o{ SELLERS : "owns"
SELLERS ||--|| SELLER_PROFILES : "has_profile"
SELLERS ||--o{ SELLER_KYC_CASES : "submits"
SELLER_KYC_CASES ||--o{ SELLER_KYC_DECISIONS : "decisions"
SELLERS ||--o{ PRODUCTS : "lists"
PRODUCTS ||--o{ PRODUCT_SKUS : "has"
PRODUCTS ||--o{ PRODUCT_BATCHES : "produces"
PRODUCT_BATCHES ||--o{ PRODUCT_SERIALS : "generates"
PRODUCTS ||--o{ PRODUCT_DOCUMENTS : "documents"
PRODUCTS ||--o{ PRODUCT_IMAGES : "images"
MODERATION_CASES ||--o{ MODERATION_STEPS : "contains"
MODERATION_CASES ||--o{ MODERATION_DECISIONS : "decisions"
MODERATION_CASES ||--o{ MODERATION_COMMENTS : "comments"
SELLER_KYC_CASES ||--o{ SELLER_DOCUMENTS : "uploads"
QRBATCH_REQUESTS ||--|| QRBATCHES : "creates"
QRBATCHES ||--o{ QRCODES : "contains"
QRCODES ||--o{ QR_STATUS_LOGS : "logs"
QRBATCHES ||--o{ QR_PRINT_JOBS : "initiates"
PRINT_TEMPLATES ||--o{ QR_PRINT_JOBS : "defines"
PRINTER_DEVICES ||--o{ QR_PRINT_JOBS : "operates"
QR_PRINT_JOBS ||--o{ PRINT_JOB_ITEMS : "items"
PRINT_JOB_ITEMS ||--|| QRCODES : "references"
QR_PRINT_JOBS ||--o{ PRINT_EXPORT_FILES : "exports"
ORDERS ||--o{ ORDER_ITEMS : "contains"
ORDERS ||--|| PAYMENTS : "payment"
ORDERS ||--|| SHIPMENTS : "shipment"
USERS ||--o{ AFFILIATES : "is"
AFFILIATES ||--o{ REFERRAL_LINKS : "creates"
AFFILIATES ||--o{ AFFILIATE_COMMISSIONS : "earns"
QRCODES ||--o{ SCAN_LOGS : "scanned"
SCAN_LOGS ||--o{ SCAN_RISK_EVENTS : "flags"
SCAN_LOGS ||--o{ SCAN_LOCATIONS : "located"
QRCODES ||--o{ FRAUD_EVENTS : "involved_in"
QRCODES ||--o{ FRAUD_CASES : "cases"
USERS ||--o{ AUDIT_LOGS : "performed"
USERS ||--o{ ADMIN_ACTION_LOGS : "admin_actions"
WEBHOOK_EVENTS ||--o{ NOTIFICATIONS : "triggers"
```

**Diagram sources**
- [schema.prisma:149-950](file://prisma/schema.prisma#L149-L950)
- [20260523000000_harden_qr_core_baseline/migration.sql:28-550](file://prisma/migrations/20260523000000_harden_qr_core_baseline/migration.sql#L28-L550)
- [20260523053122_phase_2_kyc_product_moderation/migration.sql:48-170](file://prisma/migrations/20260523053122_phase_2_kyc_product_moderation/migration.sql#L48-L170)
- [20260523090000_phase_3_qr_printing_admin_compliance/migration.sql:23-228](file://prisma/migrations/20260523090000_phase_3_qr_printing_admin_compliance/migration.sql#L23-L228)
- [20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql:1-17](file://prisma/migrations/20260524173000_phase_8_admin_qr_auth_alert_resolution/migration.sql#L1-L17)

## Performance Considerations
- Use indexes strategically:
  - Frequently filtered/sorted columns (status, entityType/entityId, timestamps)
  - Composite indexes for multi-column filters (entityType/entityId)
  - Unique indexes for high-cardinality identifiers (codes, hashes)
- Normalize carefully:
  - Separate QR status logs and audit logs to avoid large denormalized tables
  - Keep JSON fields minimal and queryable only when necessary
- Partitioning:
  - Consider time-based partitioning for scan_logs and qr_status_logs for large-scale systems
- Concurrency:
  - Use advisory locks or application-level guards for batch operations (printing, QR activation)
- Monitoring:
  - Track slow queries on indexed columns and long-running transactions

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Missing or conflicting Firebase UID/email mapping during bootstrap
  - Ensure unique mapping between Firebase UID and email
  - Use dry-run mode to preview changes
- Unexpected roles during admin bootstrap
  - Approve unexpected roles explicitly or remove them before granting ADMIN
- Owner role not found
  - Run seed script to create OWNER/ADMIN roles before assigning
- Dry-run vs real-run differences
  - Dry-run mode plans changes; real-run applies them transactionally

Operational scripts:
- Project admin bootstrap: validates and assigns ADMIN role safely
- Seed bootstrap: creates roles and optionally assigns OWNER role

**Section sources**
- [project-admin-bootstrap.ts:90-316](file://prisma/project-admin-bootstrap.ts#L90-L316)
- [seed-bootstrap.ts:25-86](file://prisma/seed-bootstrap.ts#L25-L86)

## Conclusion
The IVS Trust Platform database schema is a comprehensive, append-only, status-driven model supporting KYC, product moderation, QR lifecycle, printing, scanning, risk detection, and fraud management. Prisma ORM and PostgreSQL provide robust, maintainable persistence with clear relationships and indexes. The migration history demonstrates incremental evolution across phases, ensuring backward compatibility and extensibility.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Appendix A: Entity Relationship Diagram (ERD)
```mermaid
erDiagram
USERS ||--o{ USER_ROLES : "has"
ROLES ||--o{ USER_ROLES : "assigned"
USERS ||--o{ SESSIONS : "authenticated"
USERS ||--o{ SELLERS : "owns"
SELLERS ||--|| SELLER_PROFILES : "has_profile"
SELLERS ||--o{ SELLER_KYC_CASES : "submits"
SELLER_KYC_CASES ||--o{ SELLER_KYC_DECISIONS : "decisions"
SELLERS ||--o{ PRODUCTS : "lists"
PRODUCTS ||--o{ PRODUCT_SKUS : "has"
PRODUCTS ||--o{ PRODUCT_BATCHES : "produces"
PRODUCT_BATCHES ||--o{ PRODUCT_SERIALS : "generates"
PRODUCTS ||--o{ PRODUCT_DOCUMENTS : "documents"
PRODUCTS ||--o{ PRODUCT_IMAGES : "images"
MODERATION_CASES ||--o{ MODERATION_STEPS : "contains"
MODERATION_CASES ||--o{ MODERATION_DECISIONS : "decisions"
MODERATION_CASES ||--o{ MODERATION_COMMENTS : "comments"
SELLER_KYC_CASES ||--o{ SELLER_DOCUMENTS : "uploads"
QRBATCH_REQUESTS ||--|| QRBATCHES : "creates"
QRBATCHES ||--o{ QRCODES : "contains"
QRCODES ||--o{ QR_STATUS_LOGS : "logs"
QRBATCHES ||--o{ QR_PRINT_JOBS : "initiates"
PRINT_TEMPLATES ||--o{ QR_PRINT_JOBS : "defines"
PRINTER_DEVICES ||--o{ QR_PRINT_JOBS : "operates"
QR_PRINT_JOBS ||--o{ PRINT_JOB_ITEMS : "items"
PRINT_JOB_ITEMS ||--|| QRCODES : "references"
QR_PRINT_JOBS ||--o{ PRINT_EXPORT_FILES : "exports"
ORDERS ||--o{ ORDER_ITEMS : "contains"
ORDERS ||--|| PAYMENTS : "payment"
ORDERS ||--|| SHIPMENTS : "shipment"
USERS ||--o{ AFFILIATES : "is"
AFFILIATES ||--o{ REFERRAL_LINKS : "creates"
AFFILIATES ||--o{ AFFILIATE_COMMISSIONS : "earns"
QRCODES ||--o{ SCAN_LOGS : "scanned"
SCAN_LOGS ||--o{ SCAN_RISK_EVENTS : "flags"
SCAN_LOGS ||--o{ SCAN_LOCATIONS : "located"
QRCODES ||--o{ FRAUD_EVENTS : "involved_in"
QRCODES ||--o{ FRAUD_CASES : "cases"
USERS ||--o{ AUDIT_LOGS : "performed"
USERS ||--o{ ADMIN_ACTION_LOGS : "admin_actions"
WEBHOOK_EVENTS ||--o{ NOTIFICATIONS : "triggers"
```

**Diagram sources**
- [schema.prisma:149-950](file://prisma/schema.prisma#L149-L950)

### Appendix B: Status Transition References
- Product status transitions
- KYC status transitions
- Moderation status transitions

These define valid state changes and are enforced in application code.

**Section sources**
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules\sellers\kyc-lifecycle.ts#L1-L25)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules\moderation\moderation-lifecycle.ts#L1-L32)