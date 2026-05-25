# QR Batch Management

<cite>
**Referenced Files in This Document**
- [admin-qr-batch.controller.ts](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts)
- [admin-qr-batch-requests.controller.ts](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts)
- [products.service.ts](file://apps/api/src/modules/products/products.service.ts)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [lifecycle.ts](file://packages/qr-core/src/lifecycle.ts)
- [index.ts](file://packages/shared-types/src/index.ts)
- [schema.prisma](file://prisma/schema.prisma)
- [admin-qr-batch.e2e-spec.ts](file://apps/api/test/admin-qr-batch.e2e-spec.ts)
- [qr-batch-request-workflow.md](file://docs/qr-batch-request-workflow.md)
- [qr-printing-workflow.md](file://docs/qr-printing-workflow.md)
- [prisma-qr.repository.ts](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts)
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
This document provides comprehensive API documentation for QR batch management administrative endpoints. It covers batch creation workflows, approval processes, status tracking, and modification capabilities. Administrative controls include batch validation, approval/rejection workflows, rejection processes, and batch reporting. The documentation details request/response schemas, approval/rejection workflows, batch status transitions, and hierarchical approval processes with practical examples.

## Project Structure
The QR batch management system spans multiple modules:
- Admin controllers handle batch lifecycle operations and QR code retrieval
- Products service manages batch requests, gating rules, and approval/rejection
- QR Core service orchestrates batch creation, generation, and status transitions
- Shared types define enums and data contracts
- Prisma schema defines database models and statuses
- Tests validate end-to-end workflows and security constraints

```mermaid
graph TB
AdminCtrl["Admin Controllers<br/>admin-qr-batch.controller.ts"] --> ProductsSvc["Products Service<br/>products.service.ts"]
AdminCtrl --> QrCoreSvc["QR Core Service<br/>qr-core.service.ts"]
ProductsSvc --> QrCoreSvc
QrCoreSvc --> PrismaRepo["Prisma Repository<br/>prisma-qr.repository.ts"]
ProductsSvc --> PrismaDB["Prisma Schema<br/>schema.prisma"]
QrCoreSvc --> PrismaDB
AdminCtrl --> SharedTypes["Shared Types<br/>index.ts"]
ProductsSvc --> SharedTypes
```

**Diagram sources**
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-190)
- [products.service.ts:281-482](file://apps/api/src/modules/products/products.service.ts#L281-482)
- [qr-core.service.ts:1-200](file://packages/qr-core/src/qr-core.service.ts#L1-200)
- [prisma-qr.repository.ts:1-178](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-178)
- [schema.prisma:451-520](file://prisma/schema.prisma#L451-520)
- [index.ts:46-105](file://packages/shared-types/src/index.ts#L46-105)

**Section sources**
- [admin-qr-batch.controller.ts:1-190](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-190)
- [products.service.ts:281-482](file://apps/api/src/modules/products/products.service.ts#L281-482)
- [qr-core.service.ts:1-200](file://packages/qr-core/src/qr-core.service.ts#L1-200)
- [schema.prisma:451-520](file://prisma/schema.prisma#L451-520)
- [index.ts:46-105](file://packages/shared-types/src/index.ts#L46-105)

## Core Components
This section outlines the primary components involved in QR batch administration.

- Admin QR Batch Controller: Exposes endpoints for batch creation, generation, status transitions, and QR code retrieval
- Products Service: Manages QR batch requests, evaluates gating rules, and executes approvals/rejections
- QR Core Service: Implements batch lifecycle operations, QR code generation, and status transitions
- Shared Types: Defines enums for statuses and data contracts used across services
- Prisma Schema: Provides database models for batches, codes, and related entities
- Prisma Repository: Persists and retrieves batch and code records

**Section sources**
- [admin-qr-batch.controller.ts:25-140](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L25-140)
- [products.service.ts:281-482](file://apps/api/src/modules/products/products.service.ts#L281-482)
- [qr-core.service.ts:49-200](file://packages/qr-core/src/qr-core.service.ts#L49-200)
- [index.ts:46-105](file://packages/shared-types/src/index.ts#L46-105)
- [schema.prisma:451-520](file://prisma/schema.prisma#L451-520)
- [prisma-qr.repository.ts:13-178](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L13-178)

## Architecture Overview
The system follows a layered architecture:
- Presentation Layer: Admin controllers expose REST endpoints
- Application Layer: Products service handles business logic and gating
- Domain Layer: QR Core service manages QR lifecycle and status transitions
- Persistence Layer: Prisma repository and schema manage data storage

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant Ctrl as "AdminQrBatchController"
participant ProdSvc as "ProductsService"
participant QrSvc as "QrCoreService"
participant Repo as "PrismaQrRepository"
participant DB as "Prisma Schema"
Admin->>Ctrl : POST /v1/admin/qr-batches
Ctrl->>QrSvc : createQrBatch(input)
QrSvc->>Repo : createBatch(input)
Repo->>DB : INSERT qr_batch
DB-->>Repo : qr_batch record
Repo-->>QrSvc : batch record
QrSvc-->>Ctrl : batch
Ctrl-->>Admin : 201 Created
Admin->>Ctrl : POST /v1/admin/qr-batches/{id}/generate
Ctrl->>QrSvc : getBatch(id)
Ctrl->>QrSvc : generateQrCodesForBatch(input)
QrSvc->>Repo : findBatchById(id)
QrSvc->>Repo : saveCode(record)
Repo->>DB : INSERT qr_code(s)
DB-->>Repo : qr_code records
Repo-->>QrSvc : codes
QrSvc-->>Ctrl : codes
Ctrl-->>Admin : 201 Created
```

**Diagram sources**
- [admin-qr-batch.controller.ts:30-88](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L30-88)
- [qr-core.service.ts:57-116](file://packages/qr-core/src/qr-core.service.ts#L57-116)
- [prisma-qr.repository.ts:16-35](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L16-35)
- [schema.prisma:476-520](file://prisma/schema.prisma#L476-520)

**Section sources**
- [admin-qr-batch.controller.ts:25-140](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L25-140)
- [qr-core.service.ts:49-200](file://packages/qr-core/src/qr-core.service.ts#L49-200)
- [prisma-qr.repository.ts:13-178](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L13-178)
- [schema.prisma:476-520](file://prisma/schema.prisma#L476-520)

## Detailed Component Analysis

### Admin QR Batch Controller Endpoints
The controller exposes administrative endpoints for batch management:

- POST /v1/admin/qr-batches
  - Purpose: Create a new QR batch
  - Authentication: Requires AdminGuard
  - Request body:
    - sellerId: string
    - productId: string
    - skuId?: string
    - quantity: number
  - Response: Batch record with status CREATED

- POST /v1/admin/qr-batches/{id}/generate
  - Purpose: Generate QR codes for a batch
  - Authentication: Requires AdminGuard
  - Path params: id (batch ID)
  - Request body:
    - productBatchId?: string
    - batchId?: string
    - serialNos?: string[]
    - productSummary?: Partial<ProductSummary>
    - sellerSummary?: Partial<SellerSummary>
    - expiresAt?: string (ISO date)
  - Response: { generatedCount: number, qrCodes: QRCode[] }

- POST /v1/admin/qr-batches/{id}/pending-print
  - Purpose: Mark batch as pending print
  - Response: Updated batch record

- POST /v1/admin/qr-batches/{id}/printed
  - Purpose: Mark batch as printed
  - Response: Updated batch record

- POST /v1/admin/qr-batches/{id}/activate
  - Purpose: Activate batch
  - Response: Updated batch record

- POST /v1/admin/qr-batches/{id}/lock
  - Purpose: Lock batch
  - Response: Updated batch record

- POST /v1/admin/qr-batches/{id}/void
  - Purpose: Void batch
  - Response: Updated batch record

- GET /v1/admin/qr-batches/{id}
  - Purpose: Retrieve batch with associated QR codes
  - Response: Batch record plus qrCodes array

- GET /v1/admin/qr-codes/{publicCode}
  - Purpose: Retrieve QR code details by public code
  - Response: QR code record

Security and validation:
- All endpoints require AdminGuard
- Batch generation validates SKU presence
- Not-found errors return 404 for missing batches/codes
- QR secrets are excluded from responses

**Section sources**
- [admin-qr-batch.controller.ts:9-140](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L9-140)

### QR Batch Request Management
The system supports administrative approval of QR batch requests:

- GET /v1/admin/qr-batch-requests
  - List all QR batch requests ordered by creation time

- GET /v1/admin/qr-batch-requests/{id}
  - Retrieve a specific QR batch request

- POST /v1/admin/qr-batch-requests/{id}/approve
  - Approve a pending request
  - Validates gating rules and creates QR batch
  - Returns updated request status

- POST /v1/admin/qr-batch-requests/{id}/reject
  - Reject a pending request
  - Accepts optional reason field
  - Returns updated request status

Approval workflow:
- Request must be in PENDING_ADMIN_APPROVAL status
- Gating evaluation ensures KYC, product, and batch validity
- On approval: creates QR batch and generates codes
- On rejection: updates status with optional reason

**Section sources**
- [admin-qr-batch-requests.controller.ts:7-38](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L7-38)
- [products.service.ts:355-482](file://apps/api/src/modules/products/products.service.ts#L355-482)

### QR Status Transitions and Lifecycle
The QR lifecycle defines valid status transitions:

```mermaid
stateDiagram-v2
[*] --> CREATED
CREATED --> PENDING_PRINT : "markBatchPendingPrint"
CREATED --> VOIDED : "voidBatch"
CREATED --> EXPIRED : "expire"
CREATED --> LOCKED : "lockBatch"
PENDING_PRINT --> PRINTED : "markBatchPrinted"
PENDING_PRINT --> VOIDED : "voidBatch"
PENDING_PRINT --> EXPIRED : "expire"
PENDING_PRINT --> LOCKED : "lockBatch"
PRINTED --> ACTIVATED : "activateBatch"
PRINTED --> VOIDED : "voidBatch"
PRINTED --> EXPIRED : "expire"
PRINTED --> LOCKED : "lockBatch"
PRINTED --> RECALLED : "recall"
ACTIVATED --> GENUINE : "verification"
ACTIVATED --> SUSPECT : "verification"
ACTIVATED --> VOIDED : "voidBatch"
ACTIVATED --> EXPIRED : "expire"
ACTIVATED --> LOCKED : "lockBatch"
ACTIVATED --> RECALLED : "recall"
```

**Diagram sources**
- [lifecycle.ts:3-32](file://packages/qr-core/src/lifecycle.ts#L3-32)
- [qr-core.service.ts:130-176](file://packages/qr-core/src/qr-core.service.ts#L130-176)

Status definitions:
- CREATED: Initial batch state
- PENDING_PRINT: Queued for printing
- PRINTED: Physical printing complete
- ACTIVATED: Eligible for verification
- GENUINE/SUSPECT: Verification outcomes
- INVALID/VOIDED/EXPIRED/LOCKED/RECALLED: Special states

**Section sources**
- [lifecycle.ts:3-32](file://packages/qr-core/src/lifecycle.ts#L3-32)
- [index.ts:53-75](file://packages/shared-types/src/index.ts#L53-75)

### Data Models and Schemas
Core data structures used in batch management:

```mermaid
erDiagram
QrBatchRequest {
uuid id PK
string sellerId
string productId
string skuId
string productBatchId
int quantity
json serialNos
enum status
json reasons
uuid qrBatchId
string requestedBy
string reviewedBy
datetime reviewedAt
datetime createdAt
datetime updatedAt
}
QrBatch {
uuid id PK
string sellerId
string productId
string skuId
int quantity
enum status
string anchorId
datetime createdAt
datetime updatedAt
}
QrCode {
uuid id PK
uuid batchId FK
string publicCode UK
string qrTokenHash UK
string productHash
string payloadVersion
string hmacKid
string signature
enum status
string productId
string skuId
string productBatchId
string serialNo UK
string sellerId
datetime activatedAt
datetime expiresAt
datetime createdAt
datetime updatedAt
}
QrBatchRequest ||--o{ QrBatch : "creates"
QrBatch ||--o{ QrCode : "contains"
```

**Diagram sources**
- [schema.prisma:451-520](file://prisma/schema.prisma#L451-520)

Key fields and constraints:
- QrBatchRequest: Tracks approval workflow and gating results
- QrBatch: Stores batch-level metadata and status
- QrCode: Contains cryptographic signatures and verification data

**Section sources**
- [schema.prisma:451-520](file://prisma/schema.prisma#L451-520)
- [index.ts:142-182](file://packages/shared-types/src/index.ts#L142-182)

### Batch Generation and Validation
Batch generation involves several validation steps:

```mermaid
flowchart TD
Start([Generate Batch Request]) --> ValidateSKU["Validate SKU present"]
ValidateSKU --> SKUValid{"SKU exists?"}
SKUValid --> |No| ErrorSKU["Throw 404: SKU required"]
SKUValid --> |Yes| BuildSerials["Build serial numbers"]
BuildSerials --> GenerateCodes["Generate QR codes"]
GenerateCodes --> AnchorBlockchain["Anchor to blockchain (optional)"]
AnchorBlockchain --> LogAudit["Write audit log"]
LogAudit --> Success([Return generatedCount + codes])
ErrorSKU --> End([End])
Success --> End
```

Validation rules:
- SKU is mandatory before generation
- Serial numbers can be provided or auto-generated
- Product and seller summaries are optional but supported
- Expiration date is optional

**Diagram sources**
- [admin-qr-batch.controller.ts:43-88](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L43-88)
- [qr-core.service.ts:75-116](file://packages/qr-core/src/qr-core.service.ts#L75-116)

**Section sources**
- [admin-qr-batch.controller.ts:43-88](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L43-88)
- [qr-core.service.ts:75-116](file://packages/qr-core/src/qr-core.service.ts#L75-116)

### Hierarchical Approval Process
The approval workflow enforces administrative oversight:

```mermaid
sequenceDiagram
participant Seller as "Seller"
participant AdminUI as "Admin Portal"
participant AdminCtrl as "AdminQrBatchRequestsController"
participant ProdSvc as "ProductsService"
participant QrSvc as "QrCoreService"
Seller->>ProdSvc : requestQrBatch(input)
ProdSvc->>ProdSvc : evaluateGating()
ProdSvc-->>Seller : {allowed : true, status : PENDING_ADMIN_APPROVAL}
AdminUI->>AdminCtrl : GET /qr-batch-requests
AdminUI->>AdminCtrl : GET /qr-batch-requests/{id}
AdminUI->>AdminCtrl : POST /{id}/approve
AdminCtrl->>ProdSvc : approveQrBatchRequest(input)
ProdSvc->>ProdSvc : validateStatus()
ProdSvc->>ProdSvc : evaluateGating()
ProdSvc->>QrSvc : createQrBatch(input)
ProdSvc->>QrSvc : generateQrCodesForBatch(input)
QrSvc-->>ProdSvc : batch + codes
ProdSvc-->>AdminCtrl : updated request
AdminCtrl-->>AdminUI : approval confirmed
```

Approval criteria:
- Request must be in PENDING_ADMIN_APPROVAL
- Gating must pass all validations (KYC, product, batch, serials)
- On approval: batch created and codes generated
- On rejection: status updated with optional reason

**Diagram sources**
- [admin-qr-batch-requests.controller.ts:12-37](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L12-37)
- [products.service.ts:355-451](file://apps/api/src/modules/products/products.service.ts#L355-451)
- [qr-batch-request-workflow.md:36-48](file://docs/qr-batch-request-workflow.md#L36-48)

**Section sources**
- [admin-qr-batch-requests.controller.ts:7-38](file://apps/api/src/modules/products/admin-qr-batch-requests.controller.ts#L7-38)
- [products.service.ts:355-451](file://apps/api/src/modules/products/products.service.ts#L355-451)
- [qr-batch-request-workflow.md:1-63](file://docs/qr-batch-request-workflow.md#L1-63)

### Batch Status Tracking and Reporting
Administrative endpoints provide comprehensive batch and code visibility:

- Batch retrieval includes associated QR codes
- QR code endpoint returns sanitized product/seller summaries
- Status logs track all transitions with reasons and actors
- Audit logs capture all administrative actions

Reporting capabilities:
- Batch-level status tracking via GET /qr-batches/{id}
- Individual QR code inspection via GET /qr-codes/{publicCode}
- Bulk listing of requests via GET /qr-batch-requests

**Section sources**
- [admin-qr-batch.controller.ts:115-139](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L115-139)
- [qr-core.service.ts:426-458](file://packages/qr-core/src/qr-core.service.ts#L426-458)

## Dependency Analysis
The system exhibits clear separation of concerns:

```mermaid
graph TB
AdminCtrl["AdminQrBatchController"] --> QrCoreSvc["QrCoreService"]
AdminCtrl --> ProductsSvc["ProductsService"]
ProductsSvc --> QrCoreSvc
QrCoreSvc --> PrismaRepo["PrismaQrRepository"]
QrCoreSvc --> SharedTypes["SharedTypes"]
ProductsSvc --> SharedTypes
PrismaRepo --> PrismaSchema["Prisma Schema"]
AdminCtrl --> AdminGuard["AdminGuard"]
ProductsSvc --> AdminGuard
```

Key dependencies:
- Controllers depend on services for business logic
- Services depend on QR Core for domain operations
- QR Core depends on repository for persistence
- All components share shared types for consistency

**Diagram sources**
- [admin-qr-batch.controller.ts:1-28](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-28)
- [products.service.ts:20-26](file://apps/api/src/modules/products/products.service.ts#L20-26)
- [qr-core.service.ts:49-55](file://packages/qr-core/src/qr-core.service.ts#L49-55)
- [prisma-qr.repository.ts:13-14](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L13-14)

**Section sources**
- [admin-qr-batch.controller.ts:1-28](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L1-28)
- [products.service.ts:20-26](file://apps/api/src/modules/products/products.service.ts#L20-26)
- [qr-core.service.ts:49-55](file://packages/qr-core/src/qr-core.service.ts#L49-55)
- [prisma-qr.repository.ts:13-14](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L13-14)

## Performance Considerations
- Batch generation iterates over serial numbers; consider pagination for large quantities
- Status transitions apply to all codes in a batch; monitor for large batch sizes
- QR secret exposure is prevented by response sanitization
- Audit logging occurs for all administrative actions; ensure adequate storage capacity

## Troubleshooting Guide
Common issues and resolutions:

- Batch not found errors (404):
  - Verify batch ID exists in database
  - Check batch generation prerequisites (SKU presence)

- Invalid status transitions:
  - Ensure batch is in expected state before transition
  - Review QR status transition matrix

- Approval rejections:
  - Confirm gating evaluation passes all criteria
  - Check request status is PENDING_ADMIN_APPROVAL

- Security constraints:
  - QR secrets are excluded from all responses
  - Admin authentication required for all endpoints

**Section sources**
- [admin-qr-batch.controller.ts:47-56](file://apps/api/src/modules/admin/admin-qr-batch.controller.ts#L47-56)
- [qr-core.service.ts:426-458](file://packages/qr-core/src/qr-core.service.ts#L426-458)
- [admin-qr-batch.e2e-spec.ts:116-135](file://apps/api/test/admin-qr-batch.e2e-spec.ts#L116-135)

## Conclusion
The QR batch management system provides comprehensive administrative controls for batch creation, approval workflows, status tracking, and modification. The architecture ensures proper segregation of concerns, with clear validation, auditing, and security measures. The documented APIs enable robust batch lifecycle management while maintaining system integrity and transparency.