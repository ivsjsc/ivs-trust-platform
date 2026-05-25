# Seller Onboarding APIs

<cite>
**Referenced Files in This Document**
- [sellers.controller.ts](file://apps/api/src/modules/sellers/sellers.controller.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [kyc-lifecycle.ts](file://apps/api/src/modules/sellers/kyc-lifecycle.ts)
- [admin-seller-kyc.controller.ts](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts)
- [ekyc.provider.ts](file://apps/api/src/modules/sellers/ekyc.provider.ts)
- [auth.module.ts](file://apps/api/src/modules/auth/auth.module.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [request-context.ts](file://apps/api/src/modules/common/request-context.ts)
- [schema.prisma](file://prisma/schema.prisma)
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
This document provides comprehensive API documentation for seller onboarding and KYC endpoints. It covers seller registration, profile management, KYC document submission, and verification workflows. The documentation details multi-step KYC processes, identity verification requirements, compliance validation, authentication flows, role-based access control, and security measures. It also includes examples of complete seller onboarding journeys and integration scenarios.

## Project Structure
The seller onboarding and KYC functionality is implemented within the API application under the `apps/api` directory. Key components include:
- Controllers for seller operations and admin KYC decisions
- Service layer implementing business logic and integration with external eKYC provider
- Guards and authentication modules for RBAC
- Prisma schema defining data models for sellers, profiles, KYC cases, and documents
- End-to-end tests demonstrating complete workflows

```mermaid
graph TB
subgraph "API Application"
SC["SellersController<br/>/v1/sellers"]
SVC["SellersService"]
ASKCC["AdminSellerKycController<br/>/v1/admin/seller-kyc"]
AUTH["AuthModule<br/>FirebaseAuthGuard + RolesGuard"]
GUARD["AdminGuard"]
RC["RequestContext<br/>getActorId/getOptionalSellerId"]
PRISMA["Prisma Schema<br/>Seller/SellerProfile/SellerKycCase/SellerDocument"]
EKYC["MockEKycProvider"]
end
SC --> SVC
ASKCC --> SVC
SVC --> EKYC
SVC --> PRISMA
AUTH --> RC
GUARD --> ASKCC
```

**Diagram sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

**Section sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

## Core Components
This section outlines the primary components involved in seller onboarding and KYC:

- SellersController: Exposes endpoints for seller registration, profile retrieval/update, and KYC submission/status.
- SellersService: Implements business logic for seller operations, KYC lifecycle transitions, and integration with the eKYC provider.
- AdminSellerKycController: Provides admin endpoints for approving, rejecting, requesting more info, and suspending KYC cases.
- AuthModule and Guards: Enforce authentication and role-based access control.
- RequestContext: Extracts actor and optional seller identifiers from requests.
- Prisma Schema: Defines data models for sellers, profiles, KYC cases, and documents.
- eKYC Provider: Integrates with an external eKYC service for identity verification.

**Section sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

## Architecture Overview
The system follows a layered architecture:
- Presentation Layer: Controllers handle HTTP requests and responses.
- Application Layer: Services encapsulate business logic and orchestrate operations.
- Persistence Layer: Prisma ORM manages data models and database interactions.
- Security Layer: Authentication guards and RBAC enforce access control.
- Integration Layer: eKYC provider handles external identity verification.

```mermaid
graph TB
Client["Client Application"]
SC["SellersController"]
SVC["SellersService"]
PRISMA["PrismaService"]
EKYC["EKycProvider"]
ADMIN["AdminSellerKycController"]
AUTH["AuthModule + Guards"]
Client --> SC
SC --> SVC
SVC --> PRISMA
SVC --> EKYC
Client --> ADMIN
ADMIN --> SVC
AUTH --> SC
AUTH --> ADMIN
```

**Diagram sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)

## Detailed Component Analysis

### SellersController Endpoints
The controller exposes the following endpoints for seller onboarding and KYC:

- POST /v1/sellers/register
  - Purpose: Register a new seller with optional code, display name, and profile details.
  - Authentication: Required (FirebaseAuthGuard).
  - Authorization: N/A (any authenticated user can register).
  - Request body: code (optional), displayName (required), profile (optional).
  - Response: Seller object with initial KYC status set to DRAFT.

- GET /v1/sellers/me
  - Purpose: Retrieve the authenticated seller's profile.
  - Authentication: Required.
  - Response: Seller object including profile and KYC status.

- PATCH /v1/sellers/me/profile
  - Purpose: Update seller profile details.
  - Authentication: Required.
  - Request body: Profile fields (sellerType, legalName, taxCode, countryCode, businessAddress, contactEmail, contactPhone, metadata).
  - Response: Updated seller object.

- POST /v1/sellers/me/kyc/submit
  - Purpose: Submit KYC documents for verification.
  - Authentication: Required.
  - Request body: documents array with documentType, storageKey, checksum (optional), metadata (optional).
  - Response: KYC status and document information.

- GET /v1/sellers/me/kyc
  - Purpose: Check current KYC status and submitted documents.
  - Authentication: Required.
  - Response: KYC status, timestamps, reason for need-more-info (if applicable), and document list.

**Section sources**
- [sellers.controller.ts:10-52](file://apps/api/src/modules/sellers/sellers.controller.ts#L10-L52)

### SellersService Business Logic
The service implements core business logic:

- Registration
  - Creates a seller record with ownerUserId, code/displayName.
  - Upserts seller profile with provided details.
  - Initializes a KYC case with status DRAFT.
  - Logs audit event SELLER_REGISTER.

- Profile Management
  - Resolves seller by sellerId or ownerUserId.
  - Upserts seller profile with sanitized output (tax code masked).
  - Logs audit event SELLER_PROFILE_UPDATED.

- KYC Submission
  - Validates that the latest KYC case can be submitted (DRAFT, NEED_MORE_INFO, REJECTED, EXPIRED).
  - Transitions case to SUBMITTED and records decision.
  - Persists submitted documents.
  - Triggers auto-check by transitioning to AUTO_CHECKING.
  - Calls eKYC provider with legalName, taxCode, and document types.
  - Based on eKYC result, transitions to MANUAL_REVIEW or NEED_MORE_INFO.
  - Logs audit event SELLER_SUBMIT_KYC.

- KYC Status Retrieval
  - Fetches latest KYC case and associated documents.
  - Returns status, timestamps, and document metadata.
  - Logs audit event SELLER_KYC_ACCESSED.

- Admin Decision
  - Validates case existence.
  - Performs status transition with audit logging (APPROVED, REJECTED, NEED_MORE_INFO, SUSPENDED).
  - Returns updated case details.

- KYC Lifecycle Validation
  - Enforces valid status transitions using KYC_STATUS_TRANSITIONS.
  - Throws error for invalid transitions.

- Data Access Helpers
  - resolveSeller: Finds seller by ID or latest by ownerUserId.
  - getLatestKycCase: Retrieves most recent KYC case.
  - getSellerByIdForResponse: Builds response with seller, profile, and KYC status.

**Section sources**
- [sellers.service.ts:36-366](file://apps/api/src/modules/sellers/sellers.service.ts#L36-L366)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)

### AdminSellerKycController Endpoints
Admin endpoints for managing KYC decisions:

- POST /v1/admin/seller-kyc/:caseId/approve
  - Approve a KYC case.
  - Authentication: Required (AdminGuard).
  - Request body: reason (optional).
  - Response: Updated case with status APPROVED.

- POST /v1/admin/seller-kyc/:caseId/reject
  - Reject a KYC case.
  - Authentication: Required.
  - Request body: reason (optional).
  - Response: Updated case with status REJECTED.

- POST /v1/admin/seller-kyc/:caseId/request-more-info
  - Request more information for a KYC case.
  - Authentication: Required.
  - Request body: reason (optional).
  - Response: Updated case with status NEED_MORE_INFO.

- POST /v1/admin/seller-kyc/:caseId/suspend
  - Suspend a KYC case.
  - Authentication: Required.
  - Request body: reason (optional).
  - Response: Updated case with status SUSPENDED.

**Section sources**
- [admin-seller-kyc.controller.ts:13-55](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L55)

### eKYC Provider Integration
The system integrates with an eKYC provider for identity verification:

- Interface EKycProvider defines a verify method accepting sellerId, legalName, taxCode, and documentTypes.
- MockEKycProvider implements verification logic:
  - Requires at least one identity document and legalName for verification.
  - Returns riskScore, checks, providerReference, and redacted rawResponse.
  - Uses businessRegistryMocked flag based on presence of taxCode.

**Section sources**
- [ekyc.provider.ts:17-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L17-L56)

### Authentication and Role-Based Access Control
Security is enforced through:

- AuthModule
  - Provides FirebaseAuthGuard and RolesGuard globally.
  - Resolves authenticated user and attaches roles and sellerId to request context.
  - Supports lookup by firebaseUid or id.

- AdminGuard
  - Restricts access to admin endpoints requiring OWNER or ADMIN roles.
  - Throws ForbiddenException if roles are insufficient.

- RequestContext
  - getActorId: Extracts authenticated user ID or falls back to insecure local dev headers.
  - getOptionalSellerId: Extracts optional seller ID from context or insecure local dev headers.
  - getAdminActorId: Extracts admin actor ID with similar fallback behavior.

**Section sources**
- [auth.module.ts:12-50](file://apps/api/src/modules/auth/auth.module.ts#L12-L50)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)
- [request-context.ts:11-52](file://apps/api/src/modules/common/request-context.ts#L11-L52)

### Data Models and Relationships
The Prisma schema defines the following models:

```mermaid
erDiagram
SELLER {
uuid id PK
string ownerUserId
string code UK
string displayName
string status
json metadata
timestamp createdAt
timestamp updatedAt
}
SELLER_PROFILE {
uuid id PK
uuid sellerId UK
string sellerType
string legalName
string taxCode
string countryCode
json businessAddress
string contactEmail
string contactPhone
json metadata
timestamp createdAt
timestamp updatedAt
}
SELLER_KYC_CASE {
uuid id PK
uuid sellerId FK
enum status
timestamp submittedAt
timestamp reviewedAt
string reviewerId
string decisionNote
string providerReference
int riskScore
json metadata
timestamp createdAt
timestamp updatedAt
}
SELLER_DOCUMENT {
uuid id PK
uuid sellerId FK
uuid kycCaseId FK
string documentType
string storageKey
string checksum
string status
json metadata
timestamp createdAt
timestamp updatedAt
}
SELLER_PROFILE }o--|| SELLER : "belongs to"
SELLER ||--o{ SELLER_KYC_CASE : "has many"
SELLER ||--o{ SELLER_DOCUMENT : "has many"
SELLER_KYC_CASE ||--o{ SELLER_DOCUMENT : "contains many"
```

**Diagram sources**
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)

**Section sources**
- [schema.prisma:212-293](file://prisma/schema.prisma#L212-L293)

### KYC Status Lifecycle
The KYC process follows predefined status transitions:

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED : "submit documents"
SUBMITTED --> IN_REVIEW
SUBMITTED --> AUTO_CHECKING : "auto-check start"
AUTO_CHECKING --> MANUAL_REVIEW : "pass auto-check"
AUTO_CHECKING --> NEED_MORE_INFO : "fail auto-check"
AUTO_CHECKING --> REJECTED : "fail auto-check"
MANUAL_REVIEW --> APPROVED
MANUAL_REVIEW --> REJECTED
MANUAL_REVIEW --> NEED_MORE_INFO
MANUAL_REVIEW --> SUSPENDED
IN_REVIEW --> APPROVED
IN_REVIEW --> REJECTED
IN_REVIEW --> NEED_MORE_INFO
IN_REVIEW --> SUSPENDED
NEED_MORE_INFO --> SUBMITTED : "resubmit"
NEED_MORE_INFO --> SUSPENDED
APPROVED --> SUSPENDED
APPROVED --> EXPIRED
REJECTED --> SUBMITTED : "resubmit"
REJECTED --> SUSPENDED
SUSPENDED --> DRAFT : "manual reset"
EXPIRED --> SUBMITTED : "resubmit"
```

**Diagram sources**
- [kyc-lifecycle.ts:3-14](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L14)

**Section sources**
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)

### Complete Onboarding Workflow Example
The end-to-end test demonstrates a typical seller onboarding journey:

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Auth as "AuthModule"
participant SC as "SellersController"
participant SVC as "SellersService"
participant EKYC as "MockEKycProvider"
participant DB as "Prisma"
Client->>SC : POST /v1/sellers/register
SC->>SVC : register(ownerUserId, code, displayName, profile)
SVC->>DB : create seller + profile + kyc case (DRAFT)
SVC-->>SC : seller response
SC-->>Client : 201 Created
Client->>SC : POST /v1/sellers/me/kyc/submit
SC->>SVC : submitKyc(ownerUserId, sellerId, documents)
SVC->>DB : transition to SUBMITTED
SVC->>SVC : create documents
SVC->>SVC : transition to AUTO_CHECKING
SVC->>EKYC : verify(legalName, taxCode, documentTypes)
EKYC-->>SVC : result (verified/riskScore/checks)
SVC->>DB : transition to MANUAL_REVIEW or NEED_MORE_INFO
SVC-->>SC : KYC status
SC-->>Client : 201 Created
Admin->>AdminCtrl : POST /v1/admin/seller-kyc/ : caseId/approve
AdminCtrl->>SVC : adminDecision(APPROVED)
SVC->>DB : update case + decision log
SVC-->>AdminCtrl : updated case
AdminCtrl-->>Admin : 201 Approved
```

**Diagram sources**
- [phase2-kyc-product-moderation.e2e-spec.ts:95-181](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts#L95-L181)
- [sellers.controller.ts:10-52](file://apps/api/src/modules/sellers/sellers.controller.ts#L10-L52)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [admin-seller-kyc.controller.ts:13-22](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L22)
- [ekyc.provider.ts:27-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L27-L56)

**Section sources**
- [phase2-kyc-product-moderation.e2e-spec.ts:95-181](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts#L95-L181)

## Dependency Analysis
The following diagram illustrates dependencies among key components:

```mermaid
graph TB
SC["SellersController"] --> SVC["SellersService"]
SVC --> PRISMA["PrismaService"]
SVC --> EKYC["EKycProvider"]
ASKCC["AdminSellerKycController"] --> SVC
AUTH["AuthModule"] --> RC["RequestContext"]
GUARD["AdminGuard"] --> ASKCC
SVC --> KLC["KycLifecycle"]
```

**Diagram sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

**Section sources**
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [sellers.service.ts:1-398](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L398)
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [request-context.ts:1-53](file://apps/api/src/modules/common/request-context.ts#L1-L53)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)
- [ekyc.provider.ts:1-57](file://apps/api/src/modules/sellers/ekyc.provider.ts#L1-L57)

## Performance Considerations
- Asynchronous Operations: All service methods are asynchronous; ensure proper error handling and avoid blocking operations.
- Batch Operations: Consider batching document uploads and audit logging for improved throughput.
- Caching: Cache frequently accessed seller and KYC case data where appropriate.
- Database Indexes: Leverage existing indexes on sellerId, status, and timestamps for efficient queries.
- External Provider Latency: Account for eKYC provider latency; implement timeouts and retries as needed.

## Troubleshooting Guide
Common issues and resolutions:

- Authentication Failures
  - Symptom: 401 Unauthorized on protected endpoints.
  - Resolution: Ensure Firebase authentication is configured and user is logged in. Verify AuthModule guards are active.

- Insufficient Permissions
  - Symptom: 403 Forbidden on admin endpoints.
  - Resolution: Confirm user has OWNER or ADMIN roles via AdminGuard.

- Invalid KYC Status Transition
  - Symptom: Error when transitioning KYC status.
  - Resolution: Validate that the transition is permitted by KYC_STATUS_TRANSITIONS.

- Seller Not Found
  - Symptom: Seller profile not found errors.
  - Resolution: Ensure the authenticated user owns the seller or provide a valid sellerId.

- Missing Required Fields
  - Symptom: Bad request errors on registration or KYC submission.
  - Resolution: Verify required fields (displayName, documents[]) are present.

**Section sources**
- [admin.guard.ts:10-22](file://apps/api/src/modules/admin/admin.guard.ts#L10-L22)
- [kyc-lifecycle.ts:20-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L20-L24)
- [sellers.service.ts:323-333](file://apps/api/src/modules/sellers/sellers.service.ts#L323-L333)

## Conclusion
The seller onboarding and KYC system provides a robust, secure, and auditable framework for managing seller accounts and compliance. It enforces strict authentication and role-based access control, supports multi-step KYC workflows with automated and manual review stages, and integrates with an external eKYC provider. The documented endpoints and flows enable developers to build comprehensive seller onboarding integrations while maintaining compliance and security standards.

## Appendices

### API Reference Summary
- POST /v1/sellers/register
  - Description: Register a new seller.
  - Auth: Yes.
  - Body: code, displayName, profile.
  - Response: Seller object.

- GET /v1/sellers/me
  - Description: Retrieve seller profile.
  - Auth: Yes.
  - Response: Seller object.

- PATCH /v1/sellers/me/profile
  - Description: Update seller profile.
  - Auth: Yes.
  - Body: Profile fields.
  - Response: Updated seller object.

- POST /v1/sellers/me/kyc/submit
  - Description: Submit KYC documents.
  - Auth: Yes.
  - Body: documents[].
  - Response: KYC status and documents.

- GET /v1/sellers/me/kyc
  - Description: Check KYC status.
  - Auth: Yes.
  - Response: KYC status, timestamps, and documents.

- POST /v1/admin/seller-kyc/:caseId/approve
  - Description: Approve KYC case.
  - Auth: Yes (AdminGuard).
  - Body: reason.
  - Response: Updated case.

- POST /v1/admin/seller-kyc/:caseId/reject
  - Description: Reject KYC case.
  - Auth: Yes.
  - Body: reason.
  - Response: Updated case.

- POST /v1/admin/seller-kyc/:caseId/request-more-info
  - Description: Request more information.
  - Auth: Yes.
  - Body: reason.
  - Response: Updated case.

- POST /v1/admin/seller-kyc/:caseId/suspend
  - Description: Suspend KYC case.
  - Auth: Yes.
  - Body: reason.
  - Response: Updated case.

**Section sources**
- [sellers.controller.ts:10-52](file://apps/api/src/modules/sellers/sellers.controller.ts#L10-L52)
- [admin-seller-kyc.controller.ts:13-55](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L55)