# Domain Modules

<cite>
**Referenced Files in This Document**
- [products.module.ts](file://apps/api/src/modules/products/products.module.ts)
- [products.service.ts](file://apps/api/src/modules/products/products.service.ts)
- [product-lifecycle.ts](file://apps/api/src/modules/products/product-lifecycle.ts)
- [sellers.module.ts](file://apps/api/src/modules/sellers/sellers.module.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [kyc-lifecycle.ts](file://apps/api/src/modules/sellers/kyc-lifecycle.ts)
- [moderation.module.ts](file://apps/api/src/modules/moderation/moderation.module.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules/moderation/moderation-lifecycle.ts)
- [qr-printing.module.ts](file://apps/api/src/modules/qr-printing/qr-printing.module.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [print-job-lifecycle.ts](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts)
- [scan.module.ts](file://apps/api/src/modules/scan/scan.module.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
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
This document explains the domain modules of the IVS Trust Platform across five major business domains: Products, Sellers, Moderation, QR Printing, and Scan. It describes each module’s responsibilities, internal structure, service interactions, and integration patterns. It also covers business workflows (product creation and moderation, seller KYC and onboarding, multi-tier moderation processes, QR printing workflows, and privacy-preserving scan analytics), state management patterns, lifecycle transitions, inter-module communication, configuration options, extension points, and customization possibilities.

## Project Structure
The platform is organized as a NestJS application with domain-focused modules under apps/api/src/modules. Each domain module encapsulates its own controllers, services, lifecycle guards, and integration points. Shared cross-cutting concerns (QR core, audit logging, repositories) are provided via dedicated modules and tokens.

```mermaid
graph TB
subgraph "API Modules"
Products["ProductsModule<br/>ProductsService"]
Sellers["SellersModule<br/>SellersService"]
Moderation["ModerationModule<br/>ModerationService"]
QrPrinting["QrPrintingModule<br/>QrPrintingService"]
Scan["ScanModule"]
QrCore["QrCoreModule"]
end
subgraph "Shared Infrastructure"
Prisma["PrismaService"]
Audit["Audit Logger"]
Repositories["Repositories"]
end
Products --> QrCore
Products --> Prisma
Products --> Audit
Sellers --> QrCore
Sellers --> Prisma
Sellers --> Audit
Moderation --> Products
Moderation --> Prisma
Moderation --> Audit
QrPrinting --> QrCore
QrPrinting --> Prisma
QrPrinting --> Audit
Scan --> Prisma
Scan --> Repositories
QrCore --> Scan
```

**Diagram sources**
- [products.module.ts:1-15](file://apps/api/src/modules/products/products.module.ts#L1-L15)
- [sellers.module.ts:1-25](file://apps/api/src/modules/sellers/sellers.module.ts#L1-L25)
- [moderation.module.ts:1-23](file://apps/api/src/modules/moderation/moderation.module.ts#L1-L23)
- [qr-printing.module.ts:1-24](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L1-L24)
- [scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)

**Section sources**
- [products.module.ts:1-15](file://apps/api/src/modules/products/products.module.ts#L1-L15)
- [sellers.module.ts:1-25](file://apps/api/src/modules/sellers/sellers.module.ts#L1-L25)
- [moderation.module.ts:1-23](file://apps/api/src/modules/moderation/moderation.module.ts#L1-L23)
- [qr-printing.module.ts:1-24](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L1-L24)
- [scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)

## Core Components
- Products: Manages product lifecycle, SKUs, batches, documents, and QR batch requests. Integrates with Moderation and QR Core.
- Sellers: Handles seller registration, KYC onboarding, and profile management. Integrates with eKYC providers and Moderation.
- Moderation: Implements a three-tier moderation pipeline (AI screening → Moderator → Expert) and coordinates product status updates.
- QR Printing: Orchestrates print templates, devices, print jobs, and QR code activation post-printing. Uses QR Core for QR state transitions.
- Scan: Records privacy-preserving verification scans and supports anomaly detection and risk event logging.

**Section sources**
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)

## Architecture Overview
The domain modules share a common pattern:
- Each domain module declares its imports (shared modules like QrCoreModule, PrismaModule) and exports its primary service.
- Services depend on PrismaService for persistence, Audit Logger for immutable audit trails, and domain-specific providers (eKYC, AI Moderation, Print Export Generator).
- Inter-module communication occurs via service-to-service calls (e.g., ModerationService invokes ProductsService to update product status).

```mermaid
graph TB
ProductsService["ProductsService"]
SellersService["SellersService"]
ModerationService["ModerationService"]
QrPrintingService["QrPrintingService"]
ScanService["ScanService"]
QrCore["QrCoreModule"]
Prisma["PrismaService"]
Audit["Audit Logger"]
EKYC["eKYC Provider"]
AIModeration["AI Moderation Provider"]
PrintExport["Print Export Generator"]
ProductsService --> QrCore
ProductsService --> Prisma
ProductsService --> Audit
SellersService --> Prisma
SellersService --> Audit
SellersService --> EKYC
ModerationService --> ProductsService
ModerationService --> Prisma
ModerationService --> Audit
ModerationService --> AIModeration
QrPrintingService --> QrCore
QrPrintingService --> Prisma
QrPrintingService --> Audit
QrPrintingService --> PrintExport
ScanService --> Prisma
```

**Diagram sources**
- [products.module.ts:1-15](file://apps/api/src/modules/products/products.module.ts#L1-L15)
- [sellers.module.ts:1-25](file://apps/api/src/modules/sellers/sellers.module.ts#L1-L25)
- [moderation.module.ts:1-23](file://apps/api/src/modules/moderation/moderation.module.ts#L1-L23)
- [qr-printing.module.ts:1-24](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L1-L24)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)

## Detailed Component Analysis

### Products Domain
Responsibilities:
- Create, list, update, and manage product records.
- Manage SKUs, batches, and documents.
- Gate and request QR batches with seller KYC and product approval checks.
- Coordinate moderation case creation and status transitions.

Internal structure:
- Module imports QrCoreModule and exports ProductsService.
- Service orchestrates Prisma queries, audit logging, and QR Core integration.

Key interactions:
- On product submission, creates or reuses a moderation case and initializes moderation steps.
- On QR batch requests, evaluates gating conditions (KYC, product status, batch validity) and either blocks or creates a QR batch via QR Core.

State management:
- Product status transitions validated by a centralized lifecycle guard.
- Audit trail appended for all mutations.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Products as "ProductsService"
participant Moderation as "ModerationService"
participant QrCore as "QrCoreService"
Client->>Products : "submitProduct(productId)"
Products->>Products : "assertProductStatusTransition()"
Products->>Moderation : "ensure moderation case exists"
Moderation-->>Products : "caseId"
Products->>Products : "append audit log"
Products-->>Client : "updated product"
Client->>Products : "requestQrBatch(productId, batchId, quantity)"
Products->>Products : "evaluateQrBatchGating()"
alt "allowed"
Products->>QrCore : "createQrBatch(quantity)"
Products->>QrCore : "generateQrCodesForBatch(summary)"
Products->>Products : "append audit log"
Products-->>Client : "approved request"
else "blocked"
Products->>Products : "append audit log"
Products-->>Client : "rejected with reasons"
end
```

**Diagram sources**
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)
- [products.service.ts:284-339](file://apps/api/src/modules/products/products.service.ts#L284-L339)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)

**Section sources**
- [products.module.ts:1-15](file://apps/api/src/modules/products/products.module.ts#L1-L15)
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)

### Sellers Domain
Responsibilities:
- Register sellers and maintain profiles.
- Drive KYC onboarding with auto-check and manual review stages.
- Support administrative decisions (approve, reject, suspend).

Internal structure:
- Module imports QrCoreModule, PrismaModule, and provides a configurable eKYC provider.
- Service manages seller lifecycle and KYC transitions.

Key interactions:
- Submitting KYC triggers an auto-check via eKYC provider; transitions to manual review or needs-more-info accordingly.
- Administrative decisions update KYC case status and record audit events.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Sellers as "SellersService"
participant EKYC as "eKYC Provider"
participant Prisma as "PrismaService"
participant Audit as "Audit Logger"
Client->>Sellers : "register(displayName, profile)"
Sellers->>Prisma : "create seller and profile"
Sellers->>Prisma : "create KYC case DRAFT"
Sellers->>Audit : "append SELLER_REGISTER"
Client->>Sellers : "submitKyc(documents)"
Sellers->>Prisma : "transition to SUBMITTED/AUTO_CHECKING"
Sellers->>EKYC : "verify(profile, documents)"
EKYC-->>Sellers : "result (verified/riskScore/checks)"
Sellers->>Prisma : "transition to MANUAL_REVIEW or NEED_MORE_INFO"
Sellers->>Audit : "append SELLER_SUBMIT_KYC"
Sellers-->>Client : "KYC status and documents"
```

**Diagram sources**
- [sellers.service.ts:36-80](file://apps/api/src/modules/sellers/sellers.service.ts#L36-L80)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)

**Section sources**
- [sellers.module.ts:1-25](file://apps/api/src/modules/sellers/sellers.module.ts#L1-L25)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)

### Moderation Domain
Responsibilities:
- Implement a multi-tier moderation pipeline: AI screening → Moderator → Expert.
- Update product status and moderation case lifecycle.
- Record decisions and audit logs.

Internal structure:
- Module imports QrCoreModule and ProductsModule; provides a configurable AI moderation provider.
- Service validates expected moderation statuses before advancing.

Key interactions:
- AI screening updates moderation steps and product status; may escalate to moderator or request more info.
- Moderator/expert decisions finalize approvals or escalations; on approval, case advances to QR allowed.

```mermaid
flowchart TD
Start(["Moderation Decision"]) --> CheckExpected["Check Expected Status"]
CheckExpected --> |Valid| Transition["Transition Case & Update Product Status"]
CheckExpected --> |Invalid| Error["Throw Bad Request"]
Transition --> Log["Append Audit Log"]
Log --> End(["Done"])
Error --> End
```

**Diagram sources**
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [moderation.service.ts:117-182](file://apps/api/src/modules/moderation/moderation.service.ts#L117-L182)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)

**Section sources**
- [moderation.module.ts:1-23](file://apps/api/src/modules/moderation/moderation.module.ts#L1-L23)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)

### QR Printing Domain
Responsibilities:
- Manage print templates and printer devices.
- Create and orchestrate print jobs from QR batches.
- Export print assets and transition QR codes through print-related statuses.
- Activate print jobs to move QR codes into activated state.

Internal structure:
- Module imports QrCoreModule and provides a configurable print export generator.
- Service enforces strict print job and QR status transitions.

Key interactions:
- Creating a print job validates batch eligibility and QR statuses.
- Exporting a print job generates files and queues QR codes for printing.
- Activating a print job transitions QR codes to ACTIVATED and records audit events.

```mermaid
sequenceDiagram
participant Client as "Client"
participant QrPrinting as "QrPrintingService"
participant QrCore as "QrCoreService"
participant Prisma as "PrismaService"
participant Audit as "Audit Logger"
Client->>QrPrinting : "createPrintJob(qrBatchId, templateId)"
QrPrinting->>Prisma : "validate batch, template, device"
QrPrinting->>Prisma : "create PrintJob and items"
QrPrinting->>Audit : "append PRINT_JOB_CREATED"
Client->>QrPrinting : "exportPrintJob(format)"
QrPrinting->>QrCore : "transition linked QR codes to PENDING_PRINT"
QrPrinting->>Prisma : "create PrintExportFile"
QrPrinting->>Audit : "append PRINT_EXPORT_FILE_CREATED"
Client->>QrPrinting : "activatePrintJob()"
QrPrinting->>QrCore : "transition linked QR codes to ACTIVATED"
QrPrinting->>Prisma : "update PrintJob to ACTIVATED"
QrPrinting->>Audit : "append PRINT_JOB_ACTIVATED"
```

**Diagram sources**
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [qr-printing.service.ts:376-430](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L376-L430)
- [qr-printing.service.ts:461-546](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L461-L546)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)

**Section sources**
- [qr-printing.module.ts:1-24](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L1-L24)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)

### Scan Domain
Responsibilities:
- Record privacy-preserving verification scan events with hashed identifiers.
- Provide recent scan counting and risk event logging.
- Integrate with QR Core verification flows via shared tokens.

Internal structure:
- Module conditionally injects in-memory or Prisma-backed scan log repositories based on environment.
- Service sanitizes request context and hashes sensitive fields for privacy.

Key interactions:
- Recording a scan persists sanitized context and result metadata.
- Risk events can be associated with scan logs for anomaly detection.

```mermaid
flowchart TD
A["recordVerifyScan(request, result)"] --> B["sanitizeRequestContext()"]
B --> C["hash IP and Device Fingerprint"]
C --> D["scanLogRepository.append(...)"]
D --> E["Return ScanLogRecord"]
```

**Diagram sources**
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)

**Section sources**
- [scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)

## Dependency Analysis
- Coupling: Moderation depends on Products; Products depends on QrCore; QR Printing depends on QrCore; Scan is independent but integrates with QR Core verification.
- Cohesion: Each module encapsulates domain logic and delegates cross-cutting concerns (persistence, audit, repositories) to shared modules.
- Extension points:
  - eKYC provider injection in SellersModule.
  - AI moderation provider injection in ModerationModule.
  - Print export generator injection in QrPrintingModule.
  - Repository selection via environment flag in QrCoreModule and ScanModule.
- Configuration options:
  - USE_IN_MEMORY_REPOSITORIES toggles in-memory vs Prisma repositories for testing/dev.
  - Environment-based HMAC key provider for QR core.

```mermaid
graph LR
ModerationService --> ProductsService
ProductsService --> QrCoreService
QrPrintingService --> QrCoreService
QrCoreService --> ScanService
```

**Diagram sources**
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)

**Section sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [scan.module.ts:1-25](file://apps/api/src/modules/scan/scan.module.ts#L1-L25)

## Performance Considerations
- Batch operations: QR Printing uses transactions to ensure atomicity for QR code status updates and print job state changes.
- Validation early exits: Products gating and QR Printing eligibility checks prevent unnecessary downstream work.
- Repository selection: In-memory repositories can improve test performance; production defaults to Prisma repositories.
- Audit logging: Centralized audit logger minimizes duplication and ensures immutability.

## Troubleshooting Guide
Common issues and resolutions:
- Invalid status transitions:
  - Products: Ensure product status is in allowed set before updating; use lifecycle guards to validate transitions.
  - Moderation: Verify case is open and in expected status before decision.
  - QR Printing: Enforce print job and QR status transitions; avoid transitioning from invalid statuses.
- KYC submission errors:
  - Ensure KYC case is in DRAFT/SUBMITTED/REJECTED/EXPIRED before submitting; auto-check outcome determines escalation.
- QR batch request failures:
  - Confirm seller KYC approved, product approved, SKU/batch valid, and quantities match.
- Print job activation inconsistencies:
  - Validate all linked QR codes are PRINTED and not in invalid statuses; ensure activation sequence is followed.

**Section sources**
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [products.service.ts:580-662](file://apps/api/src/modules/products/products.service.ts#L580-L662)
- [qr-printing.service.ts:461-546](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L461-L546)

## Conclusion
The IVS Trust Platform organizes its business logic into cohesive domain modules, each with explicit responsibilities and clear integration points. Shared modules provide consistent persistence, auditing, and QR core capabilities. Lifecycle guards and strict status validations ensure predictable workflows across product creation, seller KYC, multi-tier moderation, QR printing, and privacy-preserving scan analytics. The modular design enables easy extension and customization through provider injection and environment-driven configuration.