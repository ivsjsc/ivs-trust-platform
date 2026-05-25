# Seller KYC Administration

<cite>
**Referenced Files in This Document**
- [admin-seller-kyc.controller.ts](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [kyc-lifecycle.ts](file://apps/api/src/modules/sellers/kyc-lifecycle.ts)
- [ekyc.provider.ts](file://apps/api/src/modules/sellers/ekyc.provider.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [schema.prisma](file://prisma/schema.prisma)
- [phase2-kyc-product-moderation.e2e-spec.ts](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts)
- [kyc-and-moderation-workflow.md](file://docs/kyc-and-moderation-workflow.md)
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

The Seller KYC Administration module provides comprehensive administrative capabilities for managing seller Know Your Customer (KYC) verification workflows. This system enables platform administrators to review, approve, reject, and manage seller KYC submissions while maintaining strict compliance controls and audit trails.

The module implements a sophisticated KYC lifecycle management system with automated document validation, risk assessment integration, and comprehensive administrative oversight. Administrators can approve or reject seller applications, request additional information, suspend accounts, and monitor KYC compliance across the platform.

## Project Structure

The KYC administration functionality is organized within the sellers module of the NestJS API application:

```mermaid
graph TB
subgraph "API Layer"
AKYC[AdminSellerKycController]
Svc[SellersService]
Guard[AdminGuard]
end
subgraph "Domain Layer"
KLC[KycLifecycle]
EKYC[EKYCProvider]
MockEKYC[MockEKycProvider]
end
subgraph "Data Layer"
Prisma[PrismaService]
Schema[Schema.prisma]
end
subgraph "Audit Layer"
Audit[AuditLogger]
end
AKYC --> Svc
Svc --> KLC
Svc --> EKYC
EKYC --> MockEKYC
Svc --> Prisma
Prisma --> Schema
Svc --> Audit
AKYC --> Guard
```

**Diagram sources**
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:28-398](file://apps/api/src/modules/sellers/sellers.service.ts#L28-L398)
- [kyc-lifecycle.ts:1-25](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L1-L25)

**Section sources**
- [admin-seller-kyc.controller.ts:1-57](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L57)
- [sellers.service.ts:28-398](file://apps/api/src/modules/sellers/sellers.service.ts#L28-L398)

## Core Components

### Administrative KYC Controller

The AdminSellerKycController serves as the primary interface for administrative KYC management operations. It provides four core endpoints for managing seller KYC status transitions:

- **Approve KYC**: Approve seller applications with comprehensive risk assessment
- **Reject KYC**: Reject seller applications with detailed reasoning
- **Request More Info**: Require additional documentation or information
- **Suspend KYC**: Temporarily suspend seller accounts

Each endpoint enforces strict administrative authorization and maintains detailed audit trails of all actions.

### KYC Lifecycle Management

The KYC lifecycle system implements a finite state machine with predefined status transitions. The system supports ten distinct KYC states with specific transition rules:

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED : "Seller submits"
SUBMITTED --> IN_REVIEW : "Manual review"
SUBMITTED --> AUTO_CHECKING : "Auto check"
SUBMITTED --> NEED_MORE_INFO : "Additional info required"
AUTO_CHECKING --> MANUAL_REVIEW : "Manual review"
AUTO_CHECKING --> NEED_MORE_INFO : "Additional info required"
AUTO_CHECKING --> REJECTED : "Verification failed"
IN_REVIEW --> APPROVED : "Approved"
IN_REVIEW --> REJECTED : "Rejected"
IN_REVIEW --> NEED_MORE_INFO : "Additional info required"
IN_REVIEW --> SUSPENDED : "Suspended"
MANUAL_REVIEW --> APPROVED : "Approved"
MANUAL_REVIEW --> REJECTED : "Rejected"
MANUAL_REVIEW --> NEED_MORE_INFO : "Additional info required"
MANUAL_REVIEW --> SUSPENDED : "Suspended"
APPROVED --> SUSPENDED : "Suspension"
APPROVED --> EXPIRED : "Expiration"
REJECTED --> SUBMITTED : "Re-submission"
REJECTED --> SUSPENDED : "Suspended"
NEED_MORE_INFO --> SUBMITTED : "Re-submission"
NEED_MORE_INFO --> SUSPENDED : "Suspended"
SUSPENDED --> [*]
```

**Diagram sources**
- [kyc-lifecycle.ts:3-14](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L14)
- [schema.prisma:10-21](file://prisma/schema.prisma#L10-L21)

### eKYC Integration

The system integrates with an extensible eKYC (electronic Know Your Customer) provider interface. Currently implements a mock provider that simulates identity verification processes with configurable risk scoring and document validation.

**Section sources**
- [admin-seller-kyc.controller.ts:8-56](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L8-L56)
- [kyc-lifecycle.ts:16-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L16-L24)
- [ekyc.provider.ts:17-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L17-L56)

## Architecture Overview

The KYC administration architecture follows a layered approach with clear separation of concerns:

```mermaid
sequenceDiagram
participant Admin as "Administrator"
participant Controller as "AdminSellerKycController"
participant Service as "SellersService"
participant Provider as "EKycProvider"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>Controller : POST /v1/admin/seller-kyc/{caseId}/approve
Controller->>Service : adminDecision()
Service->>DB : Get KYC Case
Service->>Service : Validate Status Transition
Service->>Provider : Verify Documents
Provider-->>Service : eKYC Result
Service->>DB : Update Case Status
Service->>Audit : Log Decision
Service-->>Controller : Decision Response
Controller-->>Admin : Approval Confirmation
```

**Diagram sources**
- [admin-seller-kyc.controller.ts:13-33](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L33)
- [sellers.service.ts:238-277](file://apps/api/src/modules/sellers/sellers.service.ts#L238-L277)
- [ekyc.provider.ts:27-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L27-L56)

## Detailed Component Analysis

### Administrative Decision Endpoints

The controller exposes four primary administrative endpoints for KYC management:

#### Approve Endpoint
- **Method**: POST
- **Path**: `/v1/admin/seller-kyc/{caseId}/approve`
- **Purpose**: Approve seller KYC applications
- **Request Body**: `{ reason: string }`
- **Response**: KYC decision with status and timestamps

#### Reject Endpoint
- **Method**: POST
- **Path**: `/v1/admin/seller-kyc/{caseId}/reject`
- **Purpose**: Reject seller KYC applications
- **Request Body**: `{ reason: string }`
- **Response**: KYC decision with rejection details

#### Request More Info Endpoint
- **Method**: POST
- **Path**: `/v1/admin/seller-kyc/{caseId}/request-more-info`
- **Purpose**: Request additional documentation or information
- **Request Body**: `{ reason: string }`
- **Response**: KYC decision with information request details

#### Suspend Endpoint
- **Method**: POST
- **Path**: `/v1/admin/seller-kyc/{caseId}/suspend`
- **Purpose**: Temporarily suspend seller accounts
- **Request Body**: `{ reason: string }`
- **Response**: KYC decision with suspension details

### KYC Status Management

The system maintains comprehensive KYC case records with detailed metadata:

```mermaid
classDiagram
class SellerKycCase {
+string id
+string sellerId
+KycStatus status
+DateTime submittedAt
+DateTime reviewedAt
+string reviewerId
+string decisionNote
+string providerReference
+number riskScore
+Json metadata
+DateTime createdAt
+DateTime updatedAt
}
class SellerKycDecision {
+string id
+string caseId
+KycStatus fromStatus
+KycStatus toStatus
+string decision
+string reason
+string actorId
+Json metadata
+DateTime createdAt
}
class SellerDocument {
+string id
+string sellerId
+string kycCaseId
+string documentType
+string storageKey
+string checksum
+string status
+Json metadata
+DateTime createdAt
+DateTime updatedAt
}
SellerKycCase --> SellerKycDecision : "has many"
SellerKycCase --> SellerDocument : "contains"
```

**Diagram sources**
- [schema.prisma:243-293](file://prisma/schema.prisma#L243-L293)

### eKYC Provider Integration

The eKYC system provides a pluggable interface for identity verification:

```mermaid
classDiagram
class EKycProvider {
<<interface>>
+verify(input) EKycResult
}
class MockEKycProvider {
+verify(input) EKycResult
}
class EKycResult {
+boolean verified
+number riskScore
+Record checks
+string providerReference
+EKycRawResponse rawResponse
}
EKycProvider <|-- MockEKycProvider
EKycProvider --> EKycResult : "returns"
```

**Diagram sources**
- [ekyc.provider.ts:17-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L17-L56)

**Section sources**
- [admin-seller-kyc.controller.ts:13-55](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L55)
- [sellers.service.ts:238-277](file://apps/api/src/modules/sellers/sellers.service.ts#L238-L277)
- [schema.prisma:243-293](file://prisma/schema.prisma#L243-L293)

## Dependency Analysis

The KYC administration system has well-defined dependencies that support maintainability and extensibility:

```mermaid
graph TD
subgraph "External Dependencies"
Nest[NestJS Framework]
Prisma[Prisma ORM]
Redis[Redis Cache]
BullMQ[BullMQ Queue]
end
subgraph "Internal Dependencies"
AuthCore[Auth Core]
AuditCore[Audit Core]
SharedTypes[Shared Types]
QrCore[QR Core]
end
subgraph "KYC Module"
Controller[AdminSellerKycController]
Service[SellersService]
Guard[AdminGuard]
Lifecycle[KycLifecycle]
Provider[EKYCProvider]
end
Controller --> Service
Service --> Prisma
Service --> Provider
Service --> Guard
Service --> Lifecycle
Controller --> AuthCore
Service --> AuditCore
Provider --> SharedTypes
Service --> QrCore
```

**Diagram sources**
- [admin-seller-kyc.controller.ts:1-6](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L1-L6)
- [sellers.service.ts:1-8](file://apps/api/src/modules/sellers/sellers.service.ts#L1-L8)

### Authorization and Security

The system implements robust administrative authorization through the AdminGuard, which validates that only users with OWNER or ADMIN roles can access KYC management endpoints. The guard integrates with the authentication system to ensure proper user context resolution.

**Section sources**
- [admin.guard.ts:4-24](file://apps/api/src/modules/admin/admin.guard.ts#L4-L24)
- [phase2-kyc-product-moderation.e2e-spec.ts:60-84](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts#L60-L84)

## Performance Considerations

The KYC administration system is designed for high-performance operations with several optimization strategies:

- **Asynchronous Processing**: eKYC verification occurs asynchronously to prevent blocking operations
- **Database Indexing**: Strategic indexing on frequently queried fields (sellerId, status, createdAt)
- **Connection Pooling**: Efficient database connection management through Prisma
- **Audit Logging**: Optimized audit trail creation with minimal performance impact
- **Response Filtering**: Automatic sanitization of sensitive data in API responses

## Troubleshooting Guide

### Common Issues and Solutions

#### Authentication Failures
- **Symptom**: 401 Unauthorized responses from KYC endpoints
- **Cause**: Missing or invalid authentication headers
- **Solution**: Ensure proper authentication headers are included in requests

#### Authorization Failures  
- **Symptom**: 403 Forbidden responses from KYC endpoints
- **Cause**: User lacks OWNER or ADMIN role
- **Solution**: Verify user has appropriate administrative privileges

#### Invalid Status Transitions
- **Symptom**: 400 Bad Request with transition errors
- **Cause**: Attempting invalid KYC status changes
- **Solution**: Review allowed transitions in the KYC lifecycle

#### KYC Case Not Found
- **Symptom**: 404 Not Found responses
- **Cause**: Invalid case ID or deleted records
- **Solution**: Verify case ID exists and is accessible

**Section sources**
- [phase2-kyc-product-moderation.e2e-spec.ts:60-84](file://apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts#L60-L84)
- [sellers.service.ts:245-249](file://apps/api/src/modules/sellers/sellers.service.ts#L245-L249)

## Conclusion

The Seller KYC Administration module provides a comprehensive, secure, and scalable solution for managing seller verification workflows. The system's modular architecture, robust security measures, and comprehensive audit capabilities make it suitable for enterprise-grade KYC management.

Key strengths include:
- **Complete Lifecycle Management**: Full support for all KYC states and transitions
- **Administrative Oversight**: Comprehensive tools for KYC review and management
- **Security First**: Built-in authorization, audit logging, and data sanitization
- **Extensible Design**: Pluggable eKYC provider interface for future integrations
- **Developer Experience**: Clear APIs, comprehensive testing, and detailed documentation

The system successfully balances operational efficiency with regulatory compliance requirements, providing administrators with the tools needed to maintain platform integrity while supporting smooth seller onboarding processes.