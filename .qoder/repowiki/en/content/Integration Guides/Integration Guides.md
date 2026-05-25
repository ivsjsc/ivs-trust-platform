# Integration Guides

<cite>
**Referenced Files in This Document**
- [README.md](file://README.md)
- [frontend-integration-guide.md](file://docs/frontend-integration-guide.md)
- [api-contract.md](file://docs/api-contract.md)
- [app.module.ts](file://apps/api/src/app.module.ts)
- [main.ts](file://apps/api/src/main.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [sellers.controller.ts](file://apps/api/src/modules/sellers/sellers.controller.ts)
- [ekyc.provider.ts](file://apps/api/src/modules/sellers/ekyc.provider.ts)
- [products.controller.ts](file://apps/api/src/modules/products/products.controller.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [webhook.module.ts](file://apps/api/src/modules/webhook/webhook.module.ts)
- [kyc-and-moderation-workflow.md](file://docs/kyc-and-moderation-workflow.md)
- [qr-batch-request-workflow.md](file://docs/qr-batch-request-workflow.md)
- [qr-printing-workflow.md](file://docs/qr-printing-workflow.md)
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
This document provides comprehensive integration guides for the IVS Trust Platform. It covers frontend integration patterns, third-party service integration points, and complete workflow implementations for QR verification, KYC, AI moderation, QR batch requests, and printing. It also includes SDK usage patterns, error handling strategies, authentication integration, webhook handling, real-time communication patterns, troubleshooting, and performance optimization tips.

## Project Structure
The platform is a NestJS monorepo with:
- apps/api: Public and admin REST APIs
- apps/worker: Background worker for asynchronous tasks
- packages/*: Shared libraries for QR core, audit, auth, shared types, and common utilities
- prisma: Database schema and migrations
- docs: Architecture, API contracts, and workflow documentation

```mermaid
graph TB
subgraph "API Layer"
APP["AppModule"]
VERIFY["VerifyController"]
SELLERS["SellersController"]
PRODUCTS["ProductsController"]
MODERATION["ModerationService"]
PRINTING["QrPrintingService"]
end
subgraph "Infrastructure"
PRISMA["PrismaService"]
AUDIT["AuditLogger"]
REDIS["Redis"]
end
subgraph "External Adapters"
EKYC["EKycProvider"]
AI["AivyAiModerationProvider"]
end
APP --> VERIFY
APP --> SELLERS
APP --> PRODUCTS
APP --> MODERATION
APP --> PRINTING
VERIFY --> PRISMA
VERIFY --> REDIS
SELLERS --> PRISMA
SELLERS --> EKYC
PRODUCTS --> PRISMA
MODERATION --> PRISMA
MODERATION --> AI
PRINTING --> PRISMA
PRINTING --> AUDIT
```

**Diagram sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

**Section sources**
- [README.md:1-42](file://README.md#L1-L42)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

## Core Components
- Public verification endpoint with rate limiting and anti-clone scan detection
- KYC submission and admin review lifecycle
- AI moderation workflow with multi-tier approvals
- QR batch request gating and admin approval flow
- QR printing domain with print job lifecycle and QR status transitions
- CORS configuration and API base URL for frontend integration

**Section sources**
- [frontend-integration-guide.md:1-44](file://docs/frontend-integration-guide.md#L1-L44)
- [api-contract.md:1-188](file://docs/api-contract.md#L1-L188)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

## Architecture Overview
The platform follows a layered architecture:
- Controllers handle HTTP requests and delegate to services
- Services encapsulate business logic and orchestrate domain operations
- Infrastructure services (Prisma, Redis) persist state and manage concurrency
- External adapters (eKYC, AI moderation) are injected via DI tokens
- Audit logger records immutable audit trails

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant API as "VerifyController"
participant QR as "QrCoreService"
participant SCAN as "ScanService"
participant ANTI as "AntiCloneScanCounterService"
participant DB as "PrismaService"
FE->>API : GET /v1/verify/ : publicCode
API->>QR : verifyQrCodeDetailed(publicCode)
QR-->>API : {response, qrStatus, qrCodeId}
API->>ANTI : recordScan({publicCode, qrCodeId})
ANTI-->>API : {exceeded, lockAcquired, ...}
API->>SCAN : recordVerifyScan(...)
SCAN->>DB : insert scan log
API-->>FE : PublicVerifyResponse
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)

**Section sources**
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)

## Detailed Component Analysis

### Frontend Integration
- Configure API base URL and allowed CORS origins as documented
- Frontend receives only safe fields; never expose QR secrets or internal metadata
- Use HTTPS domains mapped to the platform’s frontend hosts

```mermaid
flowchart TD
Start(["Frontend Init"]) --> SetBase["Set API base URL"]
SetBase --> SetCORS["Configure allowed origins"]
SetCORS --> Verify["Call /v1/verify/:publicCode"]
Verify --> SafeFields["Receive safe verification fields"]
SafeFields --> End(["Render UI"])
```

**Diagram sources**
- [frontend-integration-guide.md:12-43](file://docs/frontend-integration-guide.md#L12-L43)

**Section sources**
- [frontend-integration-guide.md:1-44](file://docs/frontend-integration-guide.md#L1-L44)
- [api-contract.md:12-27](file://docs/api-contract.md#L12-L27)

### QR Verification Implementation
- Endpoint: GET /v1/verify/:publicCode
- Validates signature and server-side state
- Applies rate limiting and anti-clone scan detection
- Writes scan logs and optional risk events
- Returns standardized result codes (GENUINE, SUSPECT, INVALID, VOIDED, EXPIRED)

```mermaid
flowchart TD
A["GET /v1/verify/:publicCode"] --> B["Rate limit check"]
B --> C["Verify QR signature and status"]
C --> D{"Frequency eligible?"}
D -- Yes --> E["Record scan and check thresholds"]
E --> F{"Exceeded threshold?"}
F -- Yes --> G["Mark QR suspect and emit risk event"]
F -- No --> H["Proceed with original status"]
D -- No --> H
G --> I["Write scan log"]
H --> I
I --> J["Return PublicVerifyResponse"]
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)

**Section sources**
- [api-contract.md:3-64](file://docs/api-contract.md#L3-L64)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)

### KYC Provider Integration
- Seller KYC lifecycle: DRAFT → SUBMITTED → AUTO_CHECKING → MANUAL_REVIEW → APPROVED
- Submission stores document metadata only; mock eKYC provider returns redacted results
- Admin actions (approve, reject, request-more-info, suspend) are audited

```mermaid
sequenceDiagram
participant S as "Seller"
participant API as "SellersController"
participant KYC as "EKycProvider"
participant DB as "PrismaService"
S->>API : POST /v1/sellers/me/kyc/submit
API->>KYC : verify({sellerId, documents...})
KYC-->>API : EKycResult (redacted)
API->>DB : update KYC case and status
API-->>S : KYC status update
```

**Diagram sources**
- [sellers.controller.ts:37-44](file://apps/api/src/modules/sellers/sellers.controller.ts#L37-L44)
- [ekyc.provider.ts:17-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L17-L57)

**Section sources**
- [api-contract.md:82-95](file://docs/api-contract.md#L82-L95)
- [kyc-and-moderation-workflow.md:1-71](file://docs/kyc-and-moderation-workflow.md#L1-L71)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

### AI Moderation Integration
- Product moderation lifecycle: DRAFT → SUBMITTED → AI_REVIEWING → MODERATOR_REVIEWING → EXPERT_REVIEWING → APPROVED
- AI screening must precede moderator review; expert approval finalizes product
- Decisions recorded with audit logs and step transitions

```mermaid
sequenceDiagram
participant S as "Seller"
participant P as "ProductsController"
participant M as "ModerationService"
participant AI as "AivyAiModerationProvider"
participant DB as "PrismaService"
S->>P : Submit product for moderation
P->>M : Open moderation case and steps
M->>AI : screen({title, description, images, documents})
AI-->>M : AiModerationResult
M->>DB : update case, steps, decisions
M-->>S : Moderation case state
```

**Diagram sources**
- [products.controller.ts:43-50](file://apps/api/src/modules/products/products.controller.ts#L43-L50)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)

**Section sources**
- [api-contract.md:96-116](file://docs/api-contract.md#L96-L116)
- [kyc-and-moderation-workflow.md:39-71](file://docs/kyc-and-moderation-workflow.md#L39-L71)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)

### QR Batch Request Workflow
- Sellers cannot generate QRs directly; requests are gated by KYC and product moderation status
- Admin approval triggers QR Core to create and generate QR codes
- Audit logs capture all request and approval actions

```mermaid
flowchart LR
A["Seller requests QR batch"] --> B["Gating rule check"]
B --> |Allowed| C["PENDING_ADMIN_APPROVAL"]
B --> |Blocked| D["Return reasons"]
C --> E["Admin approves"]
E --> F["QR Core create and generate batch"]
C --> G["Admin rejects"]
F --> H["Audit logs"]
G --> H
```

**Diagram sources**
- [qr-batch-request-workflow.md:36-48](file://docs/qr-batch-request-workflow.md#L36-L48)

**Section sources**
- [api-contract.md:117-142](file://docs/api-contract.md#L117-L142)
- [qr-batch-request-workflow.md:1-63](file://docs/qr-batch-request-workflow.md#L1-L63)

### Printing System Integration
- Print domain includes templates, devices, jobs, items, and export files
- Print job lifecycle: DRAFT → SUBMITTED → APPROVED → EXPORTING → EXPORTED → PRINTING → PRINTED → ACTIVATION_PENDING → ACTIVATED
- QR status transitions align with print job state changes; responses sanitized to avoid exposing secrets

```mermaid
sequenceDiagram
participant Admin as "Admin"
participant API as "QrPrintingService"
participant DB as "PrismaService"
participant AUDIT as "AuditLogger"
Admin->>API : Create print job
API->>DB : Validate batch and QR eligibility
API->>DB : Create PrintJob and PrintJobItems
API->>AUDIT : Append PRINT_JOB_CREATED
Admin->>API : Export print job
API->>DB : Generate export file metadata
API->>AUDIT : Append PRINT_EXPORT_FILE_CREATED and PRINT_JOB_EXPORTED
Admin->>API : Activate print job
API->>DB : Transition QR codes to ACTIVATED
API->>AUDIT : Append PRINT_JOB_ACTIVATED
```

**Diagram sources**
- [qr-printing.service.ts:229-546](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L546)

**Section sources**
- [api-contract.md:144-187](file://docs/api-contract.md#L144-L187)
- [qr-printing-workflow.md:1-50](file://docs/qr-printing-workflow.md#L1-L50)
- [qr-printing.service.ts:1-876](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L876)

### Authentication Integration
- Public endpoints are annotated with a public decorator; admin endpoints require RBAC guards
- Frontend origins are configured via environment variables and enforced via CORS
- Request context extracts actor and optional seller identifiers for authorization

```mermaid
flowchart TD
A["Incoming Request"] --> B{"Public route?"}
B -- Yes --> C["Apply Public decorator"]
B -- No --> D{"Admin route?"}
D -- Yes --> E["Apply Admin guard (RBAC)"]
D -- No --> F["Apply Auth guard"]
E --> G["Extract actor/seller from context"]
F --> G
C --> H["Proceed to controller"]
G --> H
```

**Diagram sources**
- [verify.controller.ts:13-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L20)
- [sellers.controller.ts:6-8](file://apps/api/src/modules/sellers/sellers.controller.ts#L6-L8)
- [main.ts:5-14](file://apps/api/src/main.ts#L5-L14)

**Section sources**
- [api-contract.md:66-81](file://docs/api-contract.md#L66-L81)
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)

### Webhook Handling
- Webhook module is currently empty; future webhook endpoints will be added here
- Integrate webhook routes and handlers for asynchronous notifications from external services

**Section sources**
- [webhook.module.ts:1-5](file://apps/api/src/modules/webhook/webhook.module.ts#L1-L5)

### Real-Time Communication Patterns
- The platform primarily uses synchronous HTTP APIs
- Background processing is handled via workers; consider integrating WebSocket or server-sent events for live updates if needed

[No sources needed since this section provides general guidance]

## Dependency Analysis
```mermaid
graph TB
VERIFY["VerifyController"] --> QR["QrCoreService"]
VERIFY --> SCAN["ScanService"]
VERIFY --> ANTI["AntiCloneScanCounterService"]
SELLERS["SellersController"] --> KYC["EKycProvider"]
PRODUCTS["ProductsController"] --> MOD["ModerationService"]
MOD --> AI["AivyAiModerationProvider"]
PRINT["QrPrintingService"] --> DB["PrismaService"]
PRINT --> AUDIT["AuditLogger"]
WEBHOOK["WebhookModule"] --> |future| EXT["External Services"]
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [sellers.controller.ts:8](file://apps/api/src/modules/sellers/sellers.controller.ts#L8)
- [moderation.service.ts:12-17](file://apps/api/src/modules/moderation/moderation.service.ts#L12-L17)
- [qr-printing.service.ts:28-33](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L28-L33)
- [webhook.module.ts:1-5](file://apps/api/src/modules/webhook/webhook.module.ts#L1-L5)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

## Performance Considerations
- Rate limiting on verification endpoints prevents abuse
- Redis-based atomic counters and SET NX locks protect against scan-frequency anomalies
- Pagination with safe defaults and max limits for admin lists
- Asynchronous export generation and transactional QR status transitions reduce contention
- Use connection pooling and index scans for frequently queried entities

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common integration issues and resolutions:
- Verification returns SUSPECT unexpectedly
  - Cause: Exceeded scan-frequency threshold; system marks QR suspect and writes risk event
  - Resolution: Reduce scanning frequency or adjust thresholds; inspect scan logs and risk events
- KYC submission rejected
  - Cause: Missing identity documents or profile name; mock eKYC requires both
  - Resolution: Ensure document metadata and profile are provided; re-submit
- Moderation stuck in AI screening
  - Cause: AI provider not integrated; mock result determines outcome
  - Resolution: Integrate real AI moderation provider or adjust expectations for mock behavior
- QR batch request blocked
  - Cause: KYC not approved or product not approved; serials mismatch
  - Resolution: Confirm KYC and product statuses; ensure serials exist and match quantity
- Print job creation fails
  - Cause: Invalid batch status, missing QR codes, or mismatched quantities
  - Resolution: Validate batch and QR eligibility; ensure active template and device status

**Section sources**
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)
- [ekyc.provider.ts:27-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L27-L56)
- [qr-batch-request-workflow.md:7-16](file://docs/qr-batch-request-workflow.md#L7-L16)
- [qr-printing.service.ts:240-292](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L240-L292)

## Conclusion
The IVS Trust Platform provides a secure, auditable, and extensible foundation for QR lifecycle management, KYC, moderation, and printing. Integrators should focus on safe frontend consumption, adapter-based third-party integrations, and strict adherence to workflow gating rules. Use the documented APIs, apply proper error handling, and leverage audit logs for compliance and troubleshooting.

## Appendices

### API Reference Index
- Public Verify: GET /v1/verify/:publicCode
- Admin QR Batch: POST /v1/admin/qr-batches and related endpoints
- Seller KYC: POST /v1/sellers/me/kyc/submit and admin KYC endpoints
- Product and Moderation: Product CRUD, submit, SKUs, batches, documents; moderation case endpoints
- QR Batch Request: POST /v1/sellers/me/products/:productId/qr-batches/request and admin endpoints
- QR Printing Admin: Templates, devices, jobs, exports, activations, and audits

**Section sources**
- [api-contract.md:3-187](file://docs/api-contract.md#L3-L187)