# Product Management APIs

<cite>
**Referenced Files in This Document**
- [products.controller.ts](file://apps/api/src/modules/products/products.controller.ts)
- [products.service.ts](file://apps/api/src/modules/products/products.service.ts)
- [admin-qr-batch-requests.controller.ts](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts)
- [admin-moderation.controller.ts](file://apps/api/src/modules/moderation/admin-moderation.controller.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [product-lifecycle.ts](file://apps/api/src/modules/products/product-lifecycle.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules/moderation/moderation-lifecycle.ts)
- [request-context.ts](file://apps/api/src/modules/common/request-context.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [index.ts](file://packages/shared-types/src/index.ts)
- [phase2-kyc-product-moderation.e2e-spec.ts](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts)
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
This document describes the Product Management APIs that enable sellers to create, update, retrieve, and manage product records, and to request QR batches for printed product verification. It also documents the moderation workflows that govern product status transitions and the gating mechanisms that control QR batch approvals.

The APIs are organized under a versioned base path and include:
- Product CRUD endpoints for sellers
- Product status management and moderation integration
- QR batch request submission and admin approval workflows
- Shared data models and status enumerations

Security is enforced via authentication and role-based access control (RBAC), with administrative endpoints protected by an admin guard.

## Project Structure
The product management functionality spans several modules:
- Products controller and service implement seller-facing product operations and QR batch requests
- Moderation service and controllers implement the moderation workflow for product status changes
- Lifecycle utilities define allowed status transitions for both products and moderation cases
- Shared types define statuses and identifiers used across the system
- Request context utilities extract authenticated actor and optional seller context
- Admin guard enforces OWNER/ADMIN permissions for administrative endpoints

```mermaid
graph TB
subgraph "API Layer"
PC["ProductsController<br/>/v1/products/*"]
AC["AdminQrBatchRequestsController<br/>/v1/admin/qr-batch-requests/*"]
AMC["AdminModerationController<br/>/v1/admin/moderation/cases/*"]
end
subgraph "Services"
PS["ProductsService"]
MS["ModerationService"]
end
subgraph "Core"
RC["request-context.ts"]
AG["AdminGuard"]
PL["product-lifecycle.ts"]
ML["moderation-lifecycle.ts"]
ST["shared-types/index.ts"]
end
PC --> PS
AC --> PS
AMC --> MS
PS --> RC
AC --> AG
AMC --> AG
PS --> PL
MS --> ML
PS --> ST
MS --> ST
```

**Diagram sources**
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [admin-qr-batch-requests.controller.ts:1-39](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L39)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [index.ts:1-182](file://packages/shared-types/src/index.ts#L1-L182)

**Section sources**
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [admin-qr-batch-requests.controller.ts:1-39](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L39)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [index.ts:1-182](file://packages/shared-types/src/index.ts#L1-L182)

## Core Components
- ProductsController: Exposes seller-facing endpoints for product CRUD, SKU addition, batch addition, document attachment, product retrieval, and QR batch request submission.
- ProductsService: Implements business logic for product operations, moderation integration, QR batch gating, and audit logging.
- AdminQrBatchRequestsController: Admin endpoints to list, fetch, approve, and reject QR batch requests.
- AdminModerationController: Admin endpoints to manage moderation cases (AI screening, moderator/expert decisions, requesting more info).
- ModerationService: Orchestrates moderation steps, interacts with AI provider, updates product status, and manages moderation case lifecycle.
- Lifecycle utilities: Define allowed status transitions for products and moderation cases.
- Shared types: Enumerations for ProductStatus, ModerationStatus, and QR batch request statuses.
- Security: AdminGuard restricts admin endpoints to OWNER/ADMIN roles; request-context extracts actor and optional seller context.

**Section sources**
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [products.service.ts:1-668](file://apps/api/src/modules/products/products.service.ts#L1-L668)
- [admin-qr-batch-requests.controller.ts:1-39](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L39)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [product-lifecycle.ts:1-28](file://apps/api/src/modules/products/product-lifecycle.ts#L1-L28)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [index.ts:14-65](file://packages/shared-types/src/index.ts#L14-L65)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)

## Architecture Overview
The product management APIs follow a layered architecture:
- Controllers handle HTTP requests and delegate to services
- Services encapsulate business logic, enforce validations, and coordinate external systems
- Moderation integrates with AI screening and human review steps
- QR batch requests are gated by KYC, product approval, SKU/batch validity, and serial number constraints
- Audit logs track all significant actions for compliance

```mermaid
sequenceDiagram
participant Client as "Seller Client"
participant PC as "ProductsController"
participant PS as "ProductsService"
participant MS as "ModerationService"
participant AI as "Aivy AI Provider"
participant DB as "Prisma"
Client->>PC : "POST /v1/products"
PC->>PS : "createProduct(...)"
PS->>DB : "create product"
PS-->>PC : "product response"
PC-->>Client : "201 Created"
Client->>PC : "POST /v1/products/ : id/submit"
PC->>PS : "submitProduct(...)"
PS->>DB : "update product status to SUBMITTED"
PS->>MS : "ensure moderation case"
MS->>AI : "screen product"
AI-->>MS : "screen result"
MS-->>PS : "update product status"
PS-->>PC : "product response"
PC-->>Client : "200 OK"
```

**Diagram sources**
- [products.controller.ts:10-50](file://apps/api/src/modules/products/products.controller.ts#L10-L50)
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)

## Detailed Component Analysis

### Product CRUD Endpoints
- Base path: /v1
- Authentication: Required for all seller endpoints; seller context resolved from request context
- Authorization: Enforced by request-context utilities; admin endpoints additionally protected by AdminGuard

Endpoints:
- POST /v1/products
  - Purpose: Create a new product under the authenticated seller
  - Request body: code?, name*, brand?, category?, description?, publicRef?
  - Response: Full product representation including skus, batches, and documents
  - Validation: Generates defaults for code/publicRef if omitted
  - Audit: Logs PRODUCT_CREATE

- GET /v1/products/:id
  - Purpose: Retrieve a product owned by the authenticated seller
  - Response: Full product representation
  - Validation: Throws 404 if product not found or not owned

- PATCH /v1/products/:id
  - Purpose: Update product metadata (name, brand, category, description, metadata)
  - Validation: Prevents changes to important fields when product is under review or approved
  - Audit: Logs PRODUCT_UPDATE with before/after snapshots

- GET /v1/sellers/me/products
  - Purpose: List all products for the authenticated seller
  - Response: Array of product summaries

**Section sources**
- [products.controller.ts:10-99](file://apps/api/src/modules/products/products.controller.ts#L10-L99)
- [products.service.ts:28-115](file://apps/api/src/modules/products/products.service.ts#L28-L115)
- [request-context.ts:5-36](file://apps/api/src/modules/common/request-context.ts#L5-L36)

### Product Status Management and Moderation Integration
- Submit product for moderation
  - Endpoint: POST /v1/products/:id/submit
  - Validation: Product must be in DRAFT or NEED_MORE_INFO
  - Behavior: Transitions to SUBMITTED, creates/links moderation case with initial steps

- Moderation workflow
  - Admin endpoints under /v1/admin/moderation/cases/:id/*
  - Steps: AI_SCREENING → MODERATOR_REVIEW → EXPERT_REVIEW → APPROVED_FOR_QR → QR_ALLOWED
  - Actions: ai-screen, moderator-approve/reject, expert-approve/reject, request-more-info
  - Product status updates are coordinated with moderation transitions

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED : "submitProduct()"
SUBMITTED --> AI_REVIEWING : "AI screening approved"
AI_REVIEWING --> MODERATOR_REVIEWING : "moderator approve"
MODERATOR_REVIEWING --> EXPERT_REVIEWING : "expert approve"
EXPERT_REVIEWING --> APPROVED : "expert approve"
APPROVED --> ACTIVE : "activate"
SUBMITTED --> NEED_MORE_INFO : "AI/moderator/expert reject/need more info"
AI_REVIEWING --> NEED_MORE_INFO
MODERATOR_REVIEWING --> NEED_MORE_INFO
EXPERT_REVIEWING --> NEED_MORE_INFO
SUBMITTED --> REJECTED : "AI/moderator/expert reject"
AI_REVIEWING --> REJECTED
MODERATOR_REVIEWING --> REJECTED
EXPERT_REVIEWING --> REJECTED
```

**Diagram sources**
- [product-lifecycle.ts:3-17](file://apps/api/src/modules/products/product-lifecycle.ts#L3-L17)
- [moderation-lifecycle.ts:3-25](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L25)
- [moderation.service.ts:37-172](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L172)

**Section sources**
- [products.controller.ts:43-50](file://apps/api/src/modules/products/products.controller.ts#L43-L50)
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)
- [admin-moderation.controller.ts:22-72](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L22-L72)
- [moderation.service.ts:37-172](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L172)
- [product-lifecycle.ts:19-27](file://apps/api/src/modules/products/product-lifecycle.ts#L19-L27)
- [moderation-lifecycle.ts:27-31](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L27-L31)

### QR Batch Request Submission and Approval
- Submit QR batch request
  - Endpoint: POST /v1/sellers/me/products/:productId/qr-batches/request
  - Request body: productBatchId or batchId*, quantity*, serialNos? (optional when not using serials)
  - Response: { allowed: boolean, reasons?: string[], qrBatchRequestId?: string, status?: string }
  - Gating: Validates KYC status, product approval, SKU/batch validity, batch quantity, and serial number constraints

- Admin approval/rejection
  - Endpoint: POST /v1/admin/qr-batch-requests/:id/approve
  - Endpoint: POST /v1/admin/qr-batch-requests/:id/reject (with reason)
  - Behavior: Creates QR batch via QR Core service, generates QR codes, updates request status

```mermaid
flowchart TD
Start(["Submit QR Batch Request"]) --> ResolveSeller["Resolve seller and validate context"]
ResolveSeller --> Evaluate["Evaluate gating conditions"]
Evaluate --> Allowed{"Allowed?"}
Allowed --> |No| Block["Return { allowed: false, reasons }"]
Allowed --> |Yes| CreateRequest["Create qr_batch_request with PENDING_ADMIN_APPROVAL"]
CreateRequest --> AdminReview["Admin approves or rejects"]
AdminReview --> Approve{"Approved?"}
Approve --> |No| Reject["Set status to REJECTED"]
Approve --> |Yes| CreateBatch["Create QR batch via QR Core service"]
CreateBatch --> Generate["Generate QR codes for batch"]
Generate --> UpdateRequest["Set status to QR_BATCH_CREATED"]
UpdateRequest --> End(["Done"])
Reject --> End
Block --> End
```

**Diagram sources**
- [products.service.ts:284-339](file://apps/api/src/modules/products/products.service.ts#L284-L339)
- [products.service.ts:580-662](file://apps/api/src/modules/products/products.service.ts#L580-L662)
- [admin-qr-batch-requests.controller.ts:22-37](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L22-L37)
- [products.service.ts:355-451](file://apps/api/src/modules/products/products.service.ts#L355-L451)

**Section sources**
- [products.controller.ts:101-111](file://apps/api/src/modules/products/products.controller.ts#L101-L111)
- [products.service.ts:284-339](file://apps/api/src/modules/products/products.service.ts#L284-L339)
- [products.service.ts:580-662](file://apps/api/src/modules/products/products.service.ts#L580-L662)
- [admin-qr-batch-requests.controller.ts:1-39](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L39)
- [products.service.ts:355-451](file://apps/api/src/modules/products/products.service.ts#L355-L451)

### SKU, Batch, and Document Operations
- Add SKU to product
  - Endpoint: POST /v1/products/:id/skus
  - Validation: Product must be in DRAFT or NEED_MORE_INFO
  - Response: SKU record

- Add batch to product
  - Endpoint: POST /v1/products/:id/batches
  - Validation: Quantity must be a positive integer; batch must belong to the product and SKU
  - Optional serial numbers: If usesSerials is true, serial numbers are validated and stored

- Add document to product
  - Endpoint: POST /v1/products/:id/documents
  - Validation: Product must be in DRAFT or NEED_MORE_INFO
  - Response: Document record

**Section sources**
- [products.controller.ts:52-91](file://apps/api/src/modules/products/products.controller.ts#L52-L91)
- [products.service.ts:173-282](file://apps/api/src/modules/products/products.service.ts#L173-L282)

### Authentication and Authorization
- Authentication: Extracted via request-context utilities; supports standard auth and insecure local dev headers
- Seller context: Optional sellerId can be supplied via headers for cross-seller operations
- Admin endpoints: Protected by AdminGuard requiring OWNER or ADMIN role

**Section sources**
- [request-context.ts:5-53](file://apps/api/src/modules/common/request-context.ts#L5-L53)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [admin-qr-batch-requests.controller.ts:1-8](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L8)
- [admin-moderation.controller.ts:1-8](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L8)

## Dependency Analysis
- ProductsService depends on PrismaService, AuditLogger, and QR Core service
- ModerationService depends on PrismaService, ProductsService, and an AI moderation provider
- Controllers depend on services and guards
- Lifecycle utilities are referenced by both services to enforce state transitions

```mermaid
graph LR
PC["ProductsController"] --> PS["ProductsService"]
AC["AdminQrBatchRequestsController"] --> PS
AMC["AdminModerationController"] --> MS["ModerationService"]
PS --> PRISMA["PrismaService"]
PS --> AUDIT["AuditLogger"]
PS --> QRCORE["QR Core Service"]
MS --> PRISMA
MS --> PS
MS --> AI["Aivy AI Provider"]
```

**Diagram sources**
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [admin-qr-batch-requests.controller.ts:1-39](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L1-L39)
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [products.service.ts:1-26](file://apps/api/src/modules/products/products.service.ts#L1-L26)
- [moderation.service.ts:1-17](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L17)

**Section sources**
- [products.service.ts:1-26](file://apps/api/src/modules/products/products.service.ts#L1-L26)
- [moderation.service.ts:1-17](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L17)

## Performance Considerations
- Batch creation validates quantity and serial numbers; avoid excessive batch sizes to reduce database load
- QR batch request approval triggers QR generation; batch size impacts processing time
- Moderation steps involve external AI provider; consider rate limiting and retries
- Use pagination for listing endpoints when scaling

## Troubleshooting Guide
Common errors and resolutions:
- Not Found
  - Product not found or not owned: 404
  - QR batch request not found: 404
- Bad Request
  - Attempting to change important product fields while under review or approved
  - Submitting product from invalid status
  - Batch quantity not greater than zero
  - QR batch request not in PENDING_ADMIN_APPROVAL for approval/rejection
  - Invalid serial numbers or mismatched quantities
- Unauthorized
  - Missing or invalid authentication headers
- Forbidden
  - Non-admin attempts to access admin endpoints

Audit logs capture key events for debugging and compliance.

**Section sources**
- [products.service.ts:83-92](file://apps/api/src/modules/products/products.service.ts#L83-L92)
- [products.service.ts:127-129](file://apps/api/src/modules/products/products.service.ts#L127-L129)
- [products.service.ts:214-216](file://apps/api/src/modules/products/products.service.ts#L214-L216)
- [products.service.ts:358-359](file://apps/api/src/modules/products/products.service.ts#L358-L359)
- [products.service.ts:638-651](file://apps/api/src/modules/products/products.service.ts#L638-L651)
- [admin-qr-batch-requests.controller.ts:35-37](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L35-L37)

## Conclusion
The Product Management APIs provide a comprehensive set of endpoints for sellers to manage products and for administrators to moderate content and approve QR batch requests. Robust validation, moderation workflows, and audit logging ensure secure and compliant operations. The documented status lifecycles and gating mechanisms guide integrators in building reliable onboarding and verification flows.

## Appendices

### API Definitions

- Product Creation
  - Method: POST
  - Path: /v1/products
  - Auth: Required
  - Body: { code?, name*, brand?, category?, description?, publicRef? }
  - Responses: 201 Created with product object; 400 Bad Request on validation failure; 404 Not Found if seller not found
  - Audit: PRODUCT_CREATE

- Product Retrieval
  - Method: GET
  - Path: /v1/products/{id}
  - Auth: Required
  - Responses: 200 OK with product object; 404 Not Found if not found or not owned

- Product Update
  - Method: PATCH
  - Path: /v1/products/{id}
  - Auth: Required
  - Body: { name?, brand?, category?, description?, metadata? }
  - Responses: 200 OK with updated product; 400 Bad Request if changes blocked; 404 Not Found if not found or not owned
  - Audit: PRODUCT_UPDATE

- Product Submit for Moderation
  - Method: POST
  - Path: /v1/products/{id}/submit
  - Auth: Required
  - Responses: 200 OK with product; 400 Bad Request if invalid status; 404 Not Found if not found or not owned
  - Audit: PRODUCT_SUBMIT

- SKU Addition
  - Method: POST
  - Path: /v1/products/{id}/skus
  - Auth: Required
  - Body: { skuCode*, name?, attributes? }
  - Responses: 201 Created with SKU; 400 Bad Request if product not in DRAFT/NEED_MORE_INFO; 404 Not Found if not found or not owned

- Batch Addition
  - Method: POST
  - Path: /v1/products/{id}/batches
  - Auth: Required
  - Body: { skuId*, batchCode*, quantity?, usesSerials?, serialNos?, producedAt?, expiresAt? }
  - Responses: 201 Created with batch; 400 Bad Request for invalid quantity or serials; 404 Not Found if SKU/product not found or not owned

- Document Addition
  - Method: POST
  - Path: /v1/products/{id}/documents
  - Auth: Required
  - Body: { documentType*, storageKey*, checksum?, metadata? }
  - Responses: 201 Created with document; 400 Bad Request if product not in DRAFT/NEED_MORE_INFO; 404 Not Found if not found or not owned

- List Seller Products
  - Method: GET
  - Path: /v1/sellers/me/products
  - Auth: Required
  - Responses: 200 OK with array of product summaries

- QR Batch Request Submission
  - Method: POST
  - Path: /v1/sellers/me/products/{productId}/qr-batches/request
  - Auth: Required
  - Body: { productBatchId or batchId*, quantity*, serialNos? }
  - Responses: 201 Created with { allowed, reasons?, qrBatchRequestId?, status? }; 400 Bad Request for invalid gating; 404 Not Found if not found or not owned

- Admin: List QR Batch Requests
  - Method: GET
  - Path: /v1/admin/qr-batch-requests
  - Auth: Required; AdminGuard
  - Responses: 200 OK with array of requests

- Admin: Get QR Batch Request
  - Method: GET
  - Path: /v1/admin/qr-batch-requests/{id}
  - Auth: Required; AdminGuard
  - Responses: 200 OK with request; 404 Not Found if not found

- Admin: Approve QR Batch Request
  - Method: POST
  - Path: /v1/admin/qr-batch-requests/{id}/approve
  - Auth: Required; AdminGuard
  - Responses: 200 OK with updated request; 400 Bad Request if not pending; 404 Not Found if not found
  - Audit: APPROVE_QR_BATCH_REQUEST, QR_BATCH_CREATED_FROM_APPROVED_REQUEST

- Admin: Reject QR Batch Request
  - Method: POST
  - Path: /v1/admin/qr-batch-requests/{id}/reject
  - Auth: Required; AdminGuard
  - Body: { reason? }
  - Responses: 200 OK with updated request; 400 Bad Request if not pending; 404 Not Found if not found
  - Audit: REJECT_QR_BATCH_REQUEST

- Admin: Moderation Case Management
  - Methods: GET, POST /v1/admin/moderation/cases/{id}/ai-screen
  - Methods: POST /v1/admin/moderation/cases/{id}/moderator-approve
  - Methods: POST /v1/admin/moderation/cases/{id}/moderator-reject (with needMoreInfo?)
  - Methods: POST /v1/admin/moderation/cases/{id}/expert-approve
  - Methods: POST /v1/admin/moderation/cases/{id}/expert-reject (with needMoreInfo?)
  - Methods: POST /v1/admin/moderation/cases/{id}/request-more-info
  - Auth: Required; AdminGuard
  - Responses: 200 OK with updated case; 400 Bad Request if invalid status; 404 Not Found if not found
  - Audit: AI_SCREENING_DECISION, MODERATOR_DECISION, EXPERT_DECISION, MODERATION_STATUS_CHANGED, MODERATION_REQUEST_MORE_INFO

### Data Models and Schemas
- ProductStatus: DRAFT, PENDING_REVIEW, SUBMITTED, AI_REVIEWING, MODERATOR_REVIEWING, EXPERT_REVIEWING, APPROVED, REJECTED, NEED_MORE_INFO, ACTIVE, SUSPENDED, LOCKED, ARCHIVED
- ModerationStatus: OPEN, IN_REVIEW, NEEDS_MORE_INFO, APPROVED, SELLER_SUBMIT, AI_SCREENING, MODERATOR_REVIEW, EXPERT_REVIEW, APPROVED_FOR_QR, QR_ALLOWED, NEED_MORE_INFO, REJECTED, CLOSED
- QrBatchRequestStatus: PENDING_ADMIN_APPROVAL, APPROVED, REJECTED, QR_BATCH_CREATED

**Section sources**
- [index.ts:14-65](file://packages/shared-types/src/index.ts#L14-L65)

### Example Workflows

- Complete Product Onboarding Flow
  - Create product
  - Add SKUs and batches
  - Attach documents
  - Submit product for moderation
  - Admin performs AI screening, moderator review, expert review
  - Expert approves and allows QR issuance
  - Seller requests QR batch; admin approves and QR batch is created

- Common Integration Patterns
  - Batch creation with serial numbers: Ensure usesSerials=true and provide unique serial numbers
  - Moderation gating: Ensure KYC is approved and product is approved before requesting QR batches
  - Idempotent operations: Use audit logs to detect duplicates and retry safely

**Section sources**
- [phase2-kyc-product-moderation.e2e-spec.ts:95-200](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts#L95-L200)
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)
- [moderation.service.ts:37-172](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L172)
- [admin-qr-batch-requests.controller.ts:22-37](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L22-L37)
- [products.service.ts:390-451](file://apps/api/src/modules/products/products.service.ts#L390-L451)