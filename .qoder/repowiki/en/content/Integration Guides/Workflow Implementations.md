# Workflow Implementations

<cite>
**Referenced Files in This Document**
- [kyc-and-moderation-workflow.md](file://docs/kyc-and-moderation-workflow.md)
- [qr-batch-request-workflow.md](file://docs/qr-batch-request-workflow.md)
- [qr-printing-workflow.md](file://docs/qr-printing-workflow.md)
- [kyc-lifecycle.ts](file://apps/api/src/modules/sellers/kyc-lifecycle.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules/moderation/moderation-lifecycle.ts)
- [product-lifecycle.ts](file://apps/api/src/modules/products/product-lifecycle.ts)
- [print-job-lifecycle.ts](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [products.service.ts](file://apps/api/src/modules/products/products.service.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [admin-qr-batch.controller.ts](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts)
- [admin-print-jobs.controller.ts](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [print-export.generator.ts](file://apps/api/src/modules/qr-printing/print-export.generator.ts)
- [print-response.mapper.ts](file://apps/api/src/modules/qr-printing/print-response.mapper.ts)
- [index.ts](file://packages/qr-core/src/index.ts)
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
This document provides comprehensive workflow implementation documentation for the IVS Trust Platform. It covers:
- KYC and moderation workflows with multi-tier review processes, decision tracking, and status transitions
- QR batch request workflows from initiation to approval, including administrative oversight and quality assurance
- QR printing workflow implementation including template management, batch generation, and export functionality
- State machine patterns, workflow orchestration, and inter-module coordination
- Practical configuration examples, customization guidance, and troubleshooting for common workflow issues
- Performance considerations, error recovery mechanisms, and monitoring approaches for complex business processes

## Project Structure
The platform organizes workflows by domain modules:
- KYC and moderation workflows under the sellers and moderation modules
- Product lifecycle and QR batch gating under the products module
- QR printing workflows under the qr-printing module
- QR core services and adapters under the qr-core package and module
- Administrative controllers coordinate approvals and operational actions

```mermaid
graph TB
subgraph "Domain Modules"
SvcSellers["Sellers Service<br/>KYC lifecycle"]
SvcProducts["Products Service<br/>Product lifecycle + gating"]
SvcModeration["Moderation Service<br/>Multi-tier review"]
SvcPrinting["Qr Printing Service<br/>Print job lifecycle"]
CtrlAdminQr["Admin QR Batch Controller"]
CtrlAdminPrint["Admin Print Jobs Controller"]
end
subgraph "Core Infrastructure"
CoreModule["Qr Core Module<br/>QR Core Service + Adapters"]
Tokens["Qr Core Tokens"]
Mapper["Print Response Mapper"]
ExportGen["Mock Print Export Generator"]
end
SvcSellers --> SvcProducts
SvcProducts --> SvcModeration
SvcProducts --> CoreModule
SvcPrinting --> CoreModule
CtrlAdminQr --> CoreModule
CtrlAdminPrint --> SvcPrinting
CoreModule --> Tokens
SvcPrinting --> Mapper
SvcPrinting --> ExportGen
```

**Diagram sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)
- [print-export.generator.ts:1-84](file://apps/api/src/modules/qr-printing/print-export.generator.ts#L1-L84)
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-L190)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)

**Section sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

## Core Components
This section outlines the state machines and orchestration points that define each workflow.

- KYC Lifecycle
  - States: DRAFT → SUBMITTED → AUTO_CHECKING → MANUAL_REVIEW → APPROVED, with NEED_MORE_INFO, REJECTED, SUSPENDED, EXPIRED
  - Transitions are enforced via a deterministic transition matrix and assertion utilities
  - Administrative decisions are audited and tracked

- Product Moderation Lifecycle
  - States: DRAFT → SUBMITTED → AI_REVIEWING → MODERATOR_REVIEWING → EXPERT_REVIEWING → APPROVED, with NEED_MORE_INFO, REJECTED, LOCKED, ARCHIVED
  - Multi-tier review pipeline: AI screening → Moderator review → Expert review
  - Product status updates are coordinated with moderation case progression

- Product Lifecycle (Batch Gating)
  - States: DRAFT → PENDING_REVIEW → SUBMITTED → AI_REVIEWING → MODERATOR_REVIEWING → EXPERT_REVIEWING → APPROVED → ACTIVE/Locked/Archived
  - Enforces gating rules for QR batch requests

- Print Job Lifecycle
  - States: DRAFT → SUBMITTED → APPROVED → EXPORTING → EXPORTED → PRINTING → PRINTED → ACTIVATION_PENDING → ACTIVATED, with CANCELLED, FAILED, VOIDED
  - QR status mapping: Exported → PENDING_PRINT; Printed → PRINTED; Activated → ACTIVATED

**Section sources**
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)
- [kyc-and-moderation-workflow.md:1-71](file://docs/kyc-and-moderation-workflow.md#L1-L71)
- [qr-batch-request-workflow.md:1-63](file://docs/qr-batch-request-workflow.md#L1-L63)
- [qr-printing-workflow.md:1-50](file://docs/qr-printing-workflow.md#L1-L50)

## Architecture Overview
The workflows are orchestrated through service-layer controllers and services, with explicit state transitions and audit logging. Administrative controllers enforce governance and oversight.

```mermaid
sequenceDiagram
participant Seller as "Seller"
participant ProductsSvc as "ProductsService"
participant ModerationSvc as "ModerationService"
participant SellersSvc as "SellersService"
participant QrCore as "Qr Core Service"
participant AdminQrCtrl as "AdminQrBatchController"
participant AdminPrintCtrl as "AdminPrintJobsController"
participant PrintSvc as "QrPrintingService"
Seller->>ProductsSvc : "Submit product"
ProductsSvc->>ModerationSvc : "Open moderation case + steps"
ModerationSvc-->>ProductsSvc : "AI screening decision"
ModerationSvc-->>ProductsSvc : "Moderator decision"
ModerationSvc-->>ProductsSvc : "Expert decision"
ProductsSvc-->>Seller : "Product approved"
Seller->>ProductsSvc : "Request QR batch"
ProductsSvc->>ProductsSvc : "Evaluate gating rules"
ProductsSvc-->>Seller : "Approval/Pending/Admin rejection"
AdminQrCtrl->>QrCore : "Create batch + generate codes"
AdminQrCtrl-->>Seller : "Batch ready"
AdminPrintCtrl->>PrintSvc : "Create print job"
PrintSvc-->>AdminPrintCtrl : "Approved/exported/printed/activated"
```

**Diagram sources**
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [admin-qr-batch.controller.ts:30-88](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L30-L88)
- [admin-print-jobs.controller.ts:12-87](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L12-L87)
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)

## Detailed Component Analysis

### KYC Workflow Implementation
The KYC workflow manages seller identity verification and administrative review.

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED
SUBMITTED --> AUTO_CHECKING
AUTO_CHECKING --> MANUAL_REVIEW
AUTO_CHECKING --> NEED_MORE_INFO
AUTO_CHECKING --> REJECTED
MANUAL_REVIEW --> APPROVED
MANUAL_REVIEW --> REJECTED
MANUAL_REVIEW --> NEED_MORE_INFO
MANUAL_REVIEW --> SUSPENDED
SUBMITTED --> IN_REVIEW
IN_REVIEW --> APPROVED
IN_REVIEW --> REJECTED
IN_REVIEW --> NEED_MORE_INFO
IN_REVIEW --> SUSPENDED
NEED_MORE_INFO --> SUBMITTED
NEED_MORE_INFO --> SUSPENDED
APPROVED --> SUSPENDED
APPROVED --> EXPIRED
REJECTED --> SUBMITTED
REJECTED --> SUSPENDED
SUSPENDED --> [*]
EXPIRED --> SUBMITTED
```

**Diagram sources**
- [kyc-lifecycle.ts:3-14](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L14)

Key implementation details:
- Submission validates preconditions and transitions to auto-checking
- Auto-checking invokes an eKYC provider and determines next state
- Administrative decisions update KYC case and write audit logs
- Transition assertions prevent invalid state changes

**Section sources**
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [sellers.service.ts:238-277](file://apps/api/src/modules/sellers/sellers.service.ts#L238-L277)
- [kyc-lifecycle.ts:16-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L16-L24)

### Moderation Workflow Implementation
The moderation workflow enforces a three-tier review process with decision tracking.

```mermaid
flowchart TD
Open["OPEN"] --> |Seller submit| SELLER_SUBMIT["SELLER_SUBMIT"]
SELLER_SUBMIT --> |AI screening| AI_SCREENING["AI_SCREENING"]
AI_SCREENING --> |Approve| MODERATOR_REVIEW["MODERATOR_REVIEW"]
AI_SCREENING --> |Need more info| NEEDS_MORE_INFO["NEEDS_MORE_INFO"]
AI_SCREENING --> |Reject| REJECTED["REJECTED"]
MODERATOR_REVIEW --> |Approve| EXPERT_REVIEW["EXPERT_REVIEW"]
MODERATOR_REVIEW --> |Need more info| NEEDS_MORE_INFO
MODERATOR_REVIEW --> |Reject| REJECTED
EXPERT_REVIEW --> |Approve| APPROVED_FOR_QR["APPROVED_FOR_QR"]
EXPERT_REVIEW --> |Need more info| NEEDS_MORE_INFO
EXPERT_REVIEW --> |Reject| REJECTED
APPROVED_FOR_QR --> QR_ALLOWED["QR_ALLOWED"]
QR_ALLOWED --> CLOSED["CLOSED"]
NEEDS_MORE_INFO --> SELLER_SUBMIT
NEEDS_MORE_INFO --> CLOSED
REJECTED --> CLOSED
```

**Diagram sources**
- [moderation-lifecycle.ts:3-25](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L25)

Operational flow:
- AI screening triggers product status updates and moderation step completion
- Moderator and expert decisions update both moderation and product statuses
- Audit logs capture each decision and status change
- Rejection/need-more-info paths revert product status appropriately

**Section sources**
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [moderation.service.ts:117-182](file://apps/api/src/modules/moderation/moderation.service.ts#L117-L182)
- [moderation.service.ts:184-251](file://apps/api/src/modules/moderation/moderation.service.ts#L184-L251)
- [moderation.service.ts:271-295](file://apps/api/src/modules/moderation/moderation.service.ts#L271-L295)

### QR Batch Request Workflow
The QR batch request workflow gates batch creation until KYC and product moderation are complete.

```mermaid
flowchart LR
A["Seller requests QR batch"] --> B["Evaluate gating rules"]
B --> |Allowed| C["PENDING_ADMIN_APPROVAL"]
B --> |Blocked| Z["Block response"]
C --> D["Admin approves"]
D --> E["Qr Core create batch"]
E --> F["Qr Core generate QR codes"]
F --> G["Audit logs"]
C --> H["Admin rejects"]
H --> G
```

**Diagram sources**
- [qr-batch-request-workflow.md:38-48](file://docs/qr-batch-request-workflow.md#L38-L48)
- [products.service.ts:284-339](file://apps/api/src/modules/products/products.service.ts#L284-L339)
- [products.service.ts:355-451](file://apps/api/src/modules/products/products.service.ts#L355-L451)

Gating rules:
- Seller KYC must be APPROVED
- Product must belong to seller and be APPROVED
- Product batch must be active and have sufficient quantity
- Serial numbers must be valid and match requested quantity when applicable

Administrative oversight:
- Admin controllers manage batch creation, generation, and status transitions
- Audit logs track all actions and rejections

**Section sources**
- [qr-batch-request-workflow.md:7-34](file://docs/qr-batch-request-workflow.md#L7-L34)
- [products.service.ts:580-662](file://apps/api/src/modules/products/products.service.ts#L580-L662)
- [admin-qr-batch.controller.ts:30-88](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L30-L88)

### QR Printing Workflow
The printing workflow coordinates template management, batch generation, and export.

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED
SUBMITTED --> APPROVED
SUBMITTED --> CANCELLED
APPROVED --> EXPORTING
APPROVED --> CANCELLED
EXPORTING --> EXPORTED
EXPORTING --> FAILED
EXPORTED --> PRINTING
PRINTING --> PRINTED
PRINTING --> FAILED
PRINTED --> ACTIVATION_PENDING
ACTIVATION_PENDING --> ACTIVATED
ACTIVATION_PENDING --> VOIDED
PRINTED --> VOIDED
DRAFT --> FAILED
FAILED --> [*]
CANCELLED --> [*]
VOIDED --> [*]
ACTIVATED --> [*]
```

**Diagram sources**
- [print-job-lifecycle.ts:3-16](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L16)

Operational flow:
- Admin creates print job with validation of batch eligibility and QR status
- Export generates artifacts and queues QR codes for printing
- Printing marks items printed and updates batch status
- Activation moves QR codes to ACTIVATED and records audit events
- Exception paths support cancellation, failure, and voiding

**Section sources**
- [qr-printing-workflow.md:13-45](file://docs/qr-printing-workflow.md#L13-L45)
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [qr-printing.service.ts:376-430](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L376-L430)
- [qr-printing.service.ts:438-546](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L438-L546)
- [qr-printing.service.ts:548-583](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L548-L583)

### State Machine Patterns and Orchestration
- Deterministic transition matrices enforce valid state changes across KYC, moderation, product, and print job lifecycles
- Services encapsulate orchestration logic, invoking providers (eKYC, AI moderation, export generators) and updating domain entities
- Controllers mediate administrative actions and delegate to services
- Audit logging is consistently applied around state changes and decisions

**Section sources**
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)
- [moderation.service.ts:271-295](file://apps/api/src/modules/moderation/moderation.service.ts#L271-L295)
- [qr-printing.service.ts:585-599](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L585-L599)

## Dependency Analysis
Inter-module coordination and dependencies:

```mermaid
graph TB
ProductsSvc["ProductsService"]
ModerationSvc["ModerationService"]
SellersSvc["SellersService"]
QrCoreModule["Qr Core Module"]
QrCoreTokens["Qr Core Tokens"]
QrPrintingSvc["QrPrintingService"]
AdminQrCtrl["AdminQrBatchController"]
AdminPrintCtrl["AdminPrintJobsController"]
PrintExportGen["MockPrintExportGenerator"]
PrintMapper["Print Response Mapper"]
ProductsSvc --> ModerationSvc
ProductsSvc --> QrCoreModule
ModerationSvc --> ProductsSvc
SellersSvc --> ProductsSvc
AdminQrCtrl --> QrCoreModule
QrCoreModule --> QrCoreTokens
AdminPrintCtrl --> QrPrintingSvc
QrPrintingSvc --> PrintExportGen
QrPrintingSvc --> PrintMapper
```

**Diagram sources**
- [products.service.ts:1-26](file://apps/api/src/modules/products/products.service.ts#L1-L26)
- [moderation.service.ts:1-17](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L17)
- [sellers.service.ts:1-34](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L34)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [qr-printing.service.ts:1-11](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L1-L11)
- [admin-qr-batch.controller.ts:1-28](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-L28)
- [admin-print-jobs.controller.ts:1-10](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L10)
- [print-export.generator.ts:26-48](file://apps/api/src/modules/qr-printing/print-export.generator.ts#L26-L48)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

**Section sources**
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [print-export.generator.ts:1-84](file://apps/api/src/modules/qr-printing/print-export.generator.ts#L1-L84)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)

## Performance Considerations
- Asynchronous orchestration: Services use atomic transactions for critical updates (e.g., print job creation, QR status transitions) to maintain consistency while minimizing contention.
- Bulk operations: Batch generation and export leverage efficient queries and bulk inserts to reduce round trips.
- Validation early exit: Gating rules and precondition checks short-circuit expensive operations when invalid.
- Pagination and limits: Listing endpoints enforce bounded limits to control resource usage.
- Audit overhead: Centralized audit logger minimizes duplication and ensures consistent event recording.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common workflow issues and resolutions:

- KYC submission fails
  - Cause: Attempting to submit from invalid state or missing required documents
  - Resolution: Ensure KYC is in DRAFT/NEED_MORE_INFO/REJECTED/EXPIRED and provide required documents before submitting

- Moderation decision errors
  - Cause: Attempting moderator/expert actions out of order or on closed cases
  - Resolution: Verify moderation case is in expected status and not closed/rejected

- QR batch request blocked
  - Causes: KYC not approved, product not approved, inactive batch, insufficient quantity, invalid serials
  - Resolution: Confirm seller KYC APPROVED, product APPROVED, batch ACTIVE, and serials valid if used

- Print job creation failures
  - Causes: Inactive batch, invalid QR statuses, mismatched quantities, missing active template/device
  - Resolution: Activate template/device, ensure batch eligibility, and match requested quantity to eligible QR codes

- Export/activation inconsistencies
  - Causes: Items not PRINTED or in invalid QR status
  - Resolution: Verify all items are PRINTED and not VOID/LOCKED/EXPIRED before activation

Monitoring and auditing:
- Review audit logs for all status changes and decisions
- Use administrative controllers to inspect and recover from failed states (cancel, void, fail)
- Validate QR secret sanitization in print responses to avoid exposing sensitive data

**Section sources**
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [moderation.service.ts:297-319](file://apps/api/src/modules/moderation/moderation.service.ts#L297-L319)
- [products.service.ts:580-662](file://apps/api/src/modules/products/products.service.ts#L580-L662)
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [qr-printing.service.ts:461-546](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L461-L546)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

## Conclusion
The IVS Trust Platform implements robust, auditable workflows across KYC, moderation, QR batch requests, and printing. State machines and strict transition assertions ensure predictable behavior, while administrative controllers and services provide governance and oversight. The modular architecture supports future integrations through adapters and maintains strong separation of concerns for scalability and maintainability.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Practical Configuration Examples
- KYC gating rule configuration
  - Ensure KYC status is APPROVED before allowing QR batch requests
  - Validate product ownership and APPROVED status
  - Confirm batch is ACTIVE and quantity/serials are valid

- Moderation review configuration
  - Configure AI screening to require approval before moderator review
  - Require moderator approval before expert review
  - Ensure product status updates align with moderation outcomes

- Print job configuration
  - Define active print templates and devices
  - Enforce export format selection and artifact generation
  - Map QR status transitions to print job lifecycle stages

[No sources needed since this section provides general guidance]