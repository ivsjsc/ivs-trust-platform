# Moderation Oversight

<cite>
**Referenced Files in This Document**
- [admin-moderation.controller.ts](file://apps/api/src/modules/moderation/admin-moderation.controller.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules/moderation/moderation-lifecycle.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [schema.prisma](file://prisma/schema.prisma)
- [aivy-ai-moderation.provider.ts](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts)
- [products.service.ts](file://apps/api/src/modules/products/products.service.ts)
- [admin-compliance.controller.ts](file://apps/api/src/modules/compliance/admin-compliance.controller.ts)
- [admin-qr-dashboard.controller.ts](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts)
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
This document describes the administrative moderation oversight APIs for managing content moderation workflows. It covers the multi-tier moderation process (AI screening → moderator review → expert review), administrative controls for reviewing decisions, managing reviewer queues, and monitoring moderation performance. Administrative endpoints enable listing and querying moderation cases, triggering AI screening, approving/rejecting at each tier, requesting more information, and retrieving detailed case histories with steps, decisions, and comments.

## Project Structure
The moderation oversight functionality is implemented under the moderation module with an admin-only controller and service. Supporting components include:
- Admin guard for role-based access control
- Moderation lifecycle enforcement
- Prisma schema defining moderation entities and statuses
- AI moderation provider interface (with a mock implementation)
- Product service integration for product status transitions aligned with moderation outcomes

```mermaid
graph TB
Admin["Admin Client"] --> Ctrl["AdminModerationController<br/>/v1/admin/moderation/cases"]
Ctrl --> Guard["AdminGuard<br/>OWNER/ADMIN"]
Ctrl --> Svc["ModerationService"]
Svc --> Prisma["PrismaService"]
Svc --> ProdSvc["ProductsService"]
Svc --> AI["AivyAiModerationProvider"]
Prisma --> DB["PostgreSQL via Prisma"]
```

**Diagram sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [aivy-ai-moderation.provider.ts:1-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L1-L59)
- [products.service.ts:1-200](file://apps/api/src/modules/products/products.service.ts#L1-L200)
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)

## Core Components
- AdminModerationController: Exposes REST endpoints for administrative moderation oversight under /v1/admin/moderation/cases.
- ModerationService: Implements the business logic for moderation lifecycle transitions, product status updates, AI screening orchestration, and audit logging.
- AdminGuard: Enforces OWNER or ADMIN role requirement for accessing moderation endpoints.
- Prisma schema: Defines ModerationCase, ModerationStep, ModerationDecision, ModerationComment, and related enums (ModerationStatus, ProductStatus).
- AivyAiModerationProvider: Interface for AI moderation results; mock implementation included.
- ProductsService: Integrates moderation outcomes with product status transitions.

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [schema.prisma:39-53](file://prisma/schema.prisma#L39-L53)
- [aivy-ai-moderation.provider.ts:1-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L1-L59)
- [products.service.ts:1-200](file://apps/api/src/modules/products/products.service.ts#L1-L200)

## Architecture Overview
The moderation oversight architecture enforces a strict three-tier workflow:
- AI Screening: Initial automated assessment of product evidence.
- Moderator Review: Human review of AI outcomes.
- Expert Review: Final approval or rejection with QR allowance.

Administrative actions are audited and tied to moderation and product status transitions.

```mermaid
sequenceDiagram
participant Admin as "Admin Client"
participant Ctrl as "AdminModerationController"
participant Svc as "ModerationService"
participant Prod as "ProductsService"
participant AI as "AivyAiModerationProvider"
participant DB as "PrismaService"
Admin->>Ctrl : POST /v1/admin/moderation/cases/{id}/ai-screen
Ctrl->>Svc : aiScreen({caseId, actorId})
Svc->>DB : load case & product
Svc->>AI : screen({productId,title,desc,category,images,docs})
AI-->>Svc : {approved,riskScore,policyFlags,...}
Svc->>DB : update step metadata & decision
Svc->>Prod : update product status (AI_REVIEWING/APPROVED/NEED_MORE_INFO)
Svc->>DB : transition case status (AI_SCREENING -> MODERATOR_REVIEW/APPROVED)
Svc-->>Ctrl : getCase(caseId)
Ctrl-->>Admin : {case,steps,decisions,comments}
```

**Diagram sources**
- [admin-moderation.controller.ts:22-25](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L22-L25)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [aivy-ai-moderation.provider.ts:14-23](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L14-L23)
- [products.service.ts:117-171](file://apps/api/src/modules/products/products.service.ts#L117-L171)

## Detailed Component Analysis

### AdminModerationController
Endpoints:
- GET /v1/admin/moderation/cases: List all moderation cases.
- GET /v1/admin/moderation/cases/:id: Retrieve a specific case with steps, decisions, and comments.
- POST /v1/admin/moderation/cases/:id/ai-screen: Trigger AI screening for a case.
- POST /v1/admin/moderation/cases/:id/moderator-approve: Approve at moderator tier.
- POST /v1/admin/moderation/cases/:id/moderator-reject: Reject or request more info at moderator tier.
- POST /v1/admin/moderation/cases/:id/expert-approve: Approve at expert tier.
- POST /v1/admin/moderation/cases/:id/expert-reject: Reject or request more info at expert tier.
- POST /v1/admin/moderation/cases/:id/request-more-info: Request more information for the case.

Access control:
- All endpoints are protected by AdminGuard requiring OWNER or ADMIN roles.

Request/response characteristics:
- Requests carry actor context extracted from the authenticated admin user.
- Responses return enriched case data including nested steps, decisions, and comments.

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)

### ModerationService
Responsibilities:
- Case listing and retrieval with associated steps, decisions, and comments.
- AI screening orchestration: validates case status, loads product and evidence, invokes AI provider, updates step metadata and decisions, transitions product and case statuses accordingly.
- Tiered approvals: moderator and expert approve/reject, updating product and case statuses and recording decisions.
- Request more info: moves case/product to NEED_MORE_INFO and records a decision.
- Status transition enforcement via moderation lifecycle rules.
- Audit logging for all administrative actions.

Key behaviors:
- Transition validation prevents invalid status changes.
- Product status transitions mirror moderation outcomes.
- Decision records capture who decided, when, and why.

**Section sources**
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)
- [products.service.ts:1-200](file://apps/api/src/modules/products/products.service.ts#L1-L200)

### Moderation Lifecycle
Status transitions define the allowed progression across moderation states. The service enforces these transitions to maintain workflow integrity.

```mermaid
flowchart TD
Start(["ModerationStatus"]) --> OPEN["OPEN"]
OPEN --> SELLER_SUBMIT["SELLER_SUBMIT"]
OPEN --> AI_SCREENING["AI_SCREENING"]
SELLER_SUBMIT --> AI_SCREENING
AI_SCREENING --> MODERATOR_REVIEW["MODERATOR_REVIEW"]
AI_SCREENING --> NEED_MORE_INFO["NEED_MORE_INFO"]
AI_SCREENING --> REJECTED["REJECTED"]
MODERATOR_REVIEW --> EXPERT_REVIEW["EXPERT_REVIEW"]
MODERATOR_REVIEW --> NEED_MORE_INFO
MODERATOR_REVIEW --> REJECTED
EXPERT_REVIEW --> APPROVED_FOR_QR["APPROVED_FOR_QR"]
EXPERT_REVIEW --> NEED_MORE_INFO
EXPERT_REVIEW --> REJECTED
APPROVED_FOR_QR --> QR_ALLOWED["QR_ALLOWED"]
QR_ALLOWED --> CLOSED["CLOSED"]
NEED_MORE_INFO --> SELLER_SUBMIT
NEED_MORE_INFO --> CLOSED
REJECTED --> CLOSED
```

**Diagram sources**
- [moderation-lifecycle.ts:3-25](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L25)

**Section sources**
- [moderation-lifecycle.ts:1-32](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L1-L32)

### Data Models and Entities
The moderation domain is modeled with the following entities and enums:

```mermaid
erDiagram
MODERATION_CASE {
uuid id PK
string entityType
string entityId
enum status
int priority
string openedBy
string assignedTo
json metadata
datetime createdAt
datetime updatedAt
}
MODERATION_STEP {
uuid id PK
uuid caseId FK
string stepCode
enum status
string assignedTo
datetime completedAt
json metadata
datetime createdAt
datetime updatedAt
}
MODERATION_DECISION {
uuid id PK
uuid caseId FK
string decision
string reason
string decidedBy
datetime decidedAt
json metadata
}
MODERATION_COMMENT {
uuid id PK
uuid caseId FK
string authorId
string body
enum visibility
json metadata
datetime createdAt
}
PRODUCT {
uuid id PK
uuid sellerId
string code UK
string name
string brand
string category
string description
string publicRef
enum status
json metadata
datetime createdAt
datetime updatedAt
}
MODERATION_CASE ||--o{ MODERATION_STEP : "has"
MODERATION_CASE ||--o{ MODERATION_DECISION : "has"
MODERATION_CASE ||--o{ MODERATION_COMMENT : "has"
PRODUCT ||--o{ MODERATION_CASE : "entities"
```

**Diagram sources**
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)
- [schema.prisma:295-313](file://prisma/schema.prisma#L295-L313)

**Section sources**
- [schema.prisma:39-53](file://prisma/schema.prisma#L39-L53)
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)
- [schema.prisma:295-313](file://prisma/schema.prisma#L295-L313)

### AI Moderation Provider
The AI provider interface defines the contract for moderation screening, including risk scoring, policy flags, and provider references. A mock implementation is provided for development and testing.

```mermaid
classDiagram
class AivyAiModerationProvider {
+screen(input) AiModerationResult
}
class AiModerationResult {
+boolean approved
+number riskScore
+Record~string, boolean~ checks
+string[] policyFlags
+string providerReference
+rawResponse
}
class MockAivyAiModerationProvider {
+screen(input) AiModerationResult
}
AivyAiModerationProvider <|.. MockAivyAiModerationProvider
```

**Diagram sources**
- [aivy-ai-moderation.provider.ts:14-23](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L14-L23)
- [aivy-ai-moderation.provider.ts:25-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L25-L59)

**Section sources**
- [aivy-ai-moderation.provider.ts:1-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L1-L59)

### Administrative Controls and Workflows
- Case Management: List and retrieve moderation cases with full history.
- Reviewer Assignment: Cases support assignedTo fields at case and step levels for queue management.
- Decision Overrides: Admins can approve or reject at each tier, with options to request more information.
- Queue Management: Product status transitions reflect queue movement (e.g., AI_REVIEWING, MODERATOR_REVIEWING, EXPERT_REVIEWING).
- Performance Monitoring: Related dashboards exist for QR verification and suspicious alerts, complementing moderation oversight.

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)

## Dependency Analysis
The moderation oversight stack integrates several modules and external providers:

```mermaid
graph LR
Ctrl["AdminModerationController"] --> Guard["AdminGuard"]
Ctrl --> Svc["ModerationService"]
Svc --> Prisma["PrismaService"]
Svc --> ProdSvc["ProductsService"]
Svc --> AI["AivyAiModerationProvider"]
ProdSvc --> Prisma
AI -. optional .-> ExtProv["External AI Provider"]
```

**Diagram sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [aivy-ai-moderation.provider.ts:1-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L1-L59)
- [products.service.ts:1-200](file://apps/api/src/modules/products/products.service.ts#L1-L200)

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)
- [moderation.service.ts:1-335](file://apps/api/src/modules/moderation/moderation.service.ts#L1-L335)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [aivy-ai-moderation.provider.ts:1-59](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L1-L59)
- [products.service.ts:1-200](file://apps/api/src/modules/products/products.service.ts#L1-L200)

## Performance Considerations
- Batch operations: Use pagination parameters (page, limit) when listing cases to avoid large payloads.
- Filtering: Apply filters (status, date ranges) to reduce query scope.
- Caching: Consider caching frequently accessed case summaries for dashboards.
- Audit volume: Audit logs grow with actions; archive or prune old entries periodically.

## Troubleshooting Guide
Common issues and resolutions:
- Authentication errors: Ensure the requester has OWNER or ADMIN role; otherwise AdminGuard will block access.
- Invalid status transitions: The service enforces moderation lifecycles; attempting invalid transitions will fail.
- Case not found: Retrieving non-existent cases throws a not-found error.
- Case closed or rejected: Only open cases can be modified; closed or rejected cases cannot be changed.

Operational checks:
- Verify moderation case status aligns with expected tier (e.g., MODERATOR_REVIEW before moderator actions).
- Confirm product status reflects moderation outcome (e.g., NEED_MORE_INFO, REJECTED, APPROVED).
- Review moderation decisions and steps for audit trail.

**Section sources**
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)
- [moderation.service.ts:297-319](file://apps/api/src/modules/moderation/moderation.service.ts#L297-L319)
- [moderation-lifecycle.ts:27-31](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L27-L31)

## Conclusion
The administrative moderation oversight APIs provide a robust, auditable framework for managing multi-tier moderation workflows. Admins can monitor cases, trigger AI screening, approve or reject at each tier, request additional information, and track outcomes through detailed case histories. Integration with product status ensures alignment between moderation decisions and operational readiness for QR issuance.

## Appendices

### API Reference: Administrative Moderation Endpoints
Base path: /v1/admin/moderation/cases

- GET /
  - Description: List moderation cases.
  - Auth: OWNER/ADMIN required.
  - Response: Array of moderation cases.

- GET /:id
  - Description: Retrieve a specific moderation case with nested steps, decisions, and comments.
  - Auth: OWNER/ADMIN required.
  - Response: Moderation case with associated steps, decisions, comments.

- POST /:id/ai-screen
  - Description: Trigger AI screening for the case.
  - Auth: OWNER/ADMIN required.
  - Request body: None (actor inferred from admin context).
  - Response: Updated case with AI step metadata and decision.

- POST /:id/moderator-approve
  - Description: Approve at moderator tier.
  - Auth: OWNER/ADMIN required.
  - Request body: { reason?: string }.
  - Response: Updated case.

- POST /:id/moderator-reject
  - Description: Reject or request more info at moderator tier.
  - Auth: OWNER/ADMIN required.
  - Request body: { reason?: string, needMoreInfo?: boolean }.
  - Response: Updated case.

- POST /:id/expert-approve
  - Description: Approve at expert tier.
  - Auth: OWNER/ADMIN required.
  - Request body: { reason?: string }.
  - Response: Updated case.

- POST /:id/expert-reject
  - Description: Reject or request more info at expert tier.
  - Auth: OWNER/ADMIN required.
  - Request body: { reason?: string, needMoreInfo?: boolean }.
  - Response: Updated case.

- POST /:id/request-more-info
  - Description: Request more information for the case.
  - Auth: OWNER/ADMIN required.
  - Request body: { reason?: string }.
  - Response: Updated case.

**Section sources**
- [admin-moderation.controller.ts:1-74](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L1-L74)

### Data Model Reference: Moderation Entities
- ModerationCase
  - Fields: id, entityType, entityId, status, priority, openedBy, assignedTo, metadata, timestamps.
  - Indexes: entity type/entity id, status.
- ModerationStep
  - Fields: id, caseId, stepCode, status, assignedTo, completedAt, metadata, timestamps.
  - Indexes: caseId.
- ModerationDecision
  - Fields: id, caseId, decision, reason, decidedBy, decidedAt, metadata.
  - Indexes: caseId.
- ModerationComment
  - Fields: id, caseId, authorId, body, visibility, metadata, createdAt.
  - Indexes: caseId.
- Product
  - Fields: id, sellerId, code, name, brand, category, description, publicRef, status, metadata, timestamps.
  - Indexes: sellerId, status.

**Section sources**
- [schema.prisma:393-449](file://prisma/schema.prisma#L393-L449)
- [schema.prisma:295-313](file://prisma/schema.prisma#L295-L313)

### Multi-Tier Moderation Workflow Examples
- Scenario A: AI screening approves
  - Action: POST /:id/ai-screen
  - Outcome: Case transitions to MODERATOR_REVIEW; product status to MODERATOR_REVIEWING.
- Scenario B: AI screening requests more info
  - Action: POST /:id/ai-screen
  - Outcome: Case transitions to NEED_MORE_INFO; product status to NEED_MORE_INFO.
- Scenario C: Moderator approves
  - Action: POST /:id/moderator-approve
  - Outcome: Case transitions to EXPERT_REVIEW; product status to EXPERT_REVIEWING.
- Scenario D: Expert approves
  - Action: POST /:id/expert-approve
  - Outcome: Case transitions to APPROVED_FOR_QR then QR_ALLOWED; product status to APPROVED.

**Section sources**
- [moderation.service.ts:37-172](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L172)
- [moderation-lifecycle.ts:3-25](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L25)

### Related Administrative Dashboards and Compliance
- QR Dashboard: Provides enterprise counts, QR code issuance, verification totals, and suspicious alerts.
- Compliance Tracing: Endpoints for QR batch trace, print job audit, QR code trace, and QR summaries by seller/product.

**Section sources**
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)