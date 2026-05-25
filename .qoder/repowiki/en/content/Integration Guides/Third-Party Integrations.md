# Third-Party Integrations

<cite>
**Referenced Files in This Document**
- [ekyc.provider.ts](file://apps/api/src/modules/sellers/ekyc.provider.ts)
- [kyc-lifecycle.ts](file://apps/api/src/modules/sellers/kyc-lifecycle.ts)
- [sellers.module.ts](file://apps/api/src/modules/sellers/sellers.module.ts)
- [sellers.service.ts](file://apps/api/src/modules/sellers/sellers.service.ts)
- [admin-seller-kyc.controller.ts](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts)
- [aivy-ai-moderation.provider.ts](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts)
- [moderation-lifecycle.ts](file://apps/api/src/modules/moderation/moderation-lifecycle.ts)
- [moderation.module.ts](file://apps/api/src/modules/moderation/moderation.module.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [admin-moderation.controller.ts](file://apps/api/src/modules/moderation/admin-moderation.controller.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [compliance.module.ts](file://apps/api/src/modules/compliance/compliance.module.ts)
- [webhook.module.ts](file://apps/api/src/modules/webhook/webhook.module.ts)
- [app.module.ts](file://apps/api/src/app.module.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [firebase-admin.provider.ts](file://packages/auth-core/src/firebase-admin.provider.ts)
- [firebase-auth.guard.ts](file://packages/auth-core/src/firebase-auth.guard.ts)
- [docker-compose.yml](file://docker-compose.yml)
- [PRODUCTION_DEPLOY.md](file://docs/PRODUCTION_DEPLOY.md)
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
This document explains third-party service integrations within the IVS Trust Platform, focusing on:
- KYC provider integration using the eKYC provider implementation
- AI moderation service integration with the Aivy AI provider
- Compliance system integration approaches
It also covers adapter pattern implementations, external service communication protocols, webhook handling mechanisms, configuration and authentication methods, error handling strategies, service discovery, fallback mechanisms, monitoring, troubleshooting, and performance optimization tips.

## Project Structure
The API server composes multiple modules. Third-party integrations are encapsulated behind provider interfaces and injected via NestJS dependency injection. The main application module aggregates all feature modules, including Sellers, Moderation, Compliance, and Webhook.

```mermaid
graph TB
AppModule["AppModule<br/>apps/api/src/app.module.ts"] --> SellersModule["SellersModule<br/>apps/api/src/modules/sellers/sellers.module.ts"]
AppModule --> ModerationModule["ModerationModule<br/>apps/api/src/modules/moderation/moderation.module.ts"]
AppModule --> ComplianceModule["ComplianceModule<br/>apps/api/src/modules/compliance/compliance.module.ts"]
AppModule --> WebhookModule["WebhookModule<br/>apps/api/src/modules/webhook/webhook.module.ts"]
SellersModule --> SellersService["SellersService<br/>apps/api/src/modules/sellers/sellers.service.ts"]
ModerationModule --> ModerationService["ModerationService<br/>apps/api/src/modules/moderation/moderation.service.ts"]
ComplianceModule --> ComplianceService["ComplianceService<br/>apps/api/src/modules/compliance/compliance.service.ts"]
SellersService --> EKycProvider["EKYC_PROVIDER Token<br/>apps/api/src/modules/sellers/ekyc.provider.ts"]
ModerationService --> AivyAiProvider["AIVY_AI_MODERATION_PROVIDER Token<br/>apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts"]
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [sellers.module.ts:11-23](file://apps/api/src/modules/sellers/sellers.module.ts#L11-L23)
- [moderation.module.ts:9-21](file://apps/api/src/modules/moderation/moderation.module.ts#L9-L21)
- [compliance.module.ts:7-12](file://apps/api/src/modules/compliance/compliance.module.ts#L7-L12)
- [sellers.service.ts:28-34](file://apps/api/src/modules/sellers/sellers.service.ts#L28-L34)
- [moderation.service.ts:10-17](file://apps/api/src/modules/moderation/moderation.service.ts#L10-L17)
- [ekyc.provider.ts:3](file://apps/api/src/modules/sellers/ekyc.provider.ts#L3)
- [aivy-ai-moderation.provider.ts:16](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L16)

**Section sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [sellers.module.ts:11-23](file://apps/api/src/modules/sellers/sellers.module.ts#L11-L23)
- [moderation.module.ts:9-21](file://apps/api/src/modules/moderation/moderation.module.ts#L9-L21)
- [compliance.module.ts:7-12](file://apps/api/src/modules/compliance/compliance.module.ts#L7-L12)

## Core Components
- eKYC provider interface and mock implementation:
  - Defines the verification contract and a mock provider for development and testing.
- Aivy AI moderation provider interface and mock implementation:
  - Defines the AI screening contract and a mock provider for development and testing.
- KYC lifecycle transitions:
  - Enforces valid state transitions for KYC cases.
- Moderation lifecycle transitions:
  - Enforces valid state transitions for moderation cases.
- Compliance service:
  - Provides traceability and audit logging for QR batches, print jobs, QR codes, and sellers/products.
- Webhook module:
  - Placeholder module for webhook-related features.

**Section sources**
- [ekyc.provider.ts:3-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L3-L56)
- [aivy-ai-moderation.provider.ts:14-58](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L14-L58)
- [kyc-lifecycle.ts:3-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L24)
- [moderation-lifecycle.ts:3-31](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L31)
- [compliance.service.ts:10-258](file://apps/api/src/modules/compliance/compliance.service.ts#L10-L258)
- [webhook.module.ts:1-4](file://apps/api/src/modules/webhook/webhook.module.ts#L1-L4)

## Architecture Overview
The platform uses an adapter pattern to integrate with external services:
- Providers are defined as interfaces with a DI token.
- Modules bind the token to a concrete provider implementation (mock in dev, external service in prod).
- Services depend on provider interfaces, not concrete implementations, enabling easy swapping and testing.

```mermaid
classDiagram
class EKycProvider {
+verify(input) EKycResult
}
class MockEKycProvider {
+verify(input) EKycResult
}
class AivyAiModerationProvider {
+screen(input) AiModerationResult
}
class MockAivyAiModerationProvider {
+screen(input) AiModerationResult
}
class SellersService {
-ekycProvider EKycProvider
+submitKyc(...)
}
class ModerationService {
-aiProvider AivyAiModerationProvider
+aiScreen(...)
}
MockEKycProvider ..|> EKycProvider
MockAivyAiModerationProvider ..|> AivyAiModerationProvider
SellersService --> EKycProvider : "injects via token"
ModerationService --> AivyAiModerationProvider : "injects via token"
```

**Diagram sources**
- [ekyc.provider.ts:17-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L17-L56)
- [aivy-ai-moderation.provider.ts:14-58](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L14-L58)
- [sellers.service.ts:28-34](file://apps/api/src/modules/sellers/sellers.service.ts#L28-L34)
- [moderation.service.ts:10-17](file://apps/api/src/modules/moderation/moderation.service.ts#L10-L17)

## Detailed Component Analysis

### eKYC Provider Integration (KYC)
- Adapter pattern:
  - EKycProvider interface defines the verification method.
  - Token EKYC_PROVIDER binds to a concrete provider (currently MockEKycProvider).
- Integration flow:
  - SellersService submits KYC documents and triggers verification via the provider.
  - The provider returns a structured result with verification outcome, risk score, checks, and provider reference.
  - The service updates KYC case state accordingly and records audit events.
- Lifecycle enforcement:
  - KYC status transitions are validated against a transition matrix to prevent invalid state changes.

```mermaid
sequenceDiagram
participant Admin as "AdminSellerKycController"
participant Service as "SellersService"
participant Provider as "EKYC_PROVIDER"
participant DB as "PrismaService"
Admin->>Service : POST /v1/admin/seller-kyc/ : caseId/approve|reject|request-more-info|suspend
Service->>DB : Load KYC case and documents
Service->>Provider : verify({sellerId, legalName, taxCode, documentTypes})
Provider-->>Service : EKycResult
Service->>DB : Transition case and record decision/providerReference/riskScore
Service-->>Admin : Updated KYC case
```

**Diagram sources**
- [admin-seller-kyc.controller.ts:13-55](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L55)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [ekyc.provider.ts:27-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L27-L56)
- [kyc-lifecycle.ts:3-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L24)

**Section sources**
- [ekyc.provider.ts:3-56](file://apps/api/src/modules/sellers/ekyc.provider.ts#L3-L56)
- [sellers.module.ts:14-21](file://apps/api/src/modules/sellers/sellers.module.ts#L14-L21)
- [sellers.service.ts:135-211](file://apps/api/src/modules/sellers/sellers.service.ts#L135-L211)
- [admin-seller-kyc.controller.ts:13-55](file://apps/api/src/modules/sellers/admin-seller-kyc.controller.ts#L13-L55)
- [kyc-lifecycle.ts:3-24](file://apps/api/src/modules/sellers/kyc-lifecycle.ts#L3-L24)

### Aivy AI Moderation Provider Integration
- Adapter pattern:
  - AivyAiModerationProvider interface defines the screen method.
  - Token AIVY_AI_MODERATION_PROVIDER binds to a concrete provider (currently MockAivyAiModerationProvider).
- Integration flow:
  - ModerationService orchestrates AI screening for a moderation case.
  - It collects product metadata and invokes the provider’s screen method.
  - Based on the result, it updates moderation steps, decisions, and product status, and records audit events.
- Lifecycle enforcement:
  - Moderation status transitions are validated against a transition matrix.

```mermaid
sequenceDiagram
participant Admin as "AdminModerationController"
participant Service as "ModerationService"
participant Provider as "AIVY_AI_MODERATION_PROVIDER"
participant DB as "PrismaService"
Admin->>Service : POST /v1/admin/moderation/cases/ : id/ai-screen
Service->>DB : Load case, product, documents, images
Service->>Service : Transition case to AI_SCREENING
Service->>Provider : screen({productId, title, description, category, imagesMetadata, documentsMetadata})
Provider-->>Service : AiModerationResult
Service->>DB : Update step/decision with result metadata
alt Approved
Service->>DB : Transition to MODERATOR_REVIEW
else Needs More Info
Service->>DB : Transition to NEEDS_MORE_INFO
end
Service-->>Admin : Case with updated state
```

**Diagram sources**
- [admin-moderation.controller.ts:22-25](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L22-L25)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [aivy-ai-moderation.provider.ts:25-58](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L25-L58)
- [moderation-lifecycle.ts:3-31](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L31)

**Section sources**
- [aivy-ai-moderation.provider.ts:14-58](file://apps/api/src/modules/moderation/aivy-ai-moderation.provider.ts#L14-L58)
- [moderation.module.ts:15-18](file://apps/api/src/modules/moderation/moderation.module.ts#L15-L18)
- [moderation.service.ts:37-115](file://apps/api/src/modules/moderation/moderation.service.ts#L37-L115)
- [admin-moderation.controller.ts:22-25](file://apps/api/src/modules/moderation/admin-moderation.controller.ts#L22-L25)
- [moderation-lifecycle.ts:3-31](file://apps/api/src/modules/moderation/moderation-lifecycle.ts#L3-L31)

### Compliance System Integration Approaches
- ComplianceService provides traceability and audit logging for:
  - QR batch traces
  - Print job audits
  - QR code traces
  - Seller and product summaries
- It writes audit logs through an injected audit logger and sanitizes responses for safe exposure.

```mermaid
flowchart TD
Start(["Compliance Trace Request"]) --> ResolveEntity["Resolve Entity and Related Data"]
ResolveEntity --> BuildSummary["Build Summary and Timeline"]
BuildSummary --> WriteAudit["Write Audit Log"]
WriteAudit --> Sanitize["Sanitize Response"]
Sanitize --> End(["Return Trace"])
```

**Diagram sources**
- [compliance.service.ts:16-65](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L65)
- [compliance.service.ts:127-189](file://apps/api/src/modules/compliance/compliance.service.ts#L127-L189)
- [compliance.service.ts:191-219](file://apps/api/src/modules/compliance/compliance.service.ts#L191-L219)
- [compliance.service.ts:221-249](file://apps/api/src/modules/compliance/compliance.service.ts#L221-L249)

**Section sources**
- [compliance.service.ts:10-258](file://apps/api/src/modules/compliance/compliance.service.ts#L10-L258)
- [compliance.module.ts:7-12](file://apps/api/src/modules/compliance/compliance.module.ts#L7-L12)

### Webhook Handling Mechanisms
- The WebhookModule is currently empty and serves as a placeholder for future webhook features.
- No webhook controllers or handlers are present in the current codebase snapshot.

**Section sources**
- [webhook.module.ts:1-4](file://apps/api/src/modules/webhook/webhook.module.ts#L1-L4)

## Dependency Analysis
- Providers are bound via tokens in their respective modules:
  - EKYC_PROVIDER → MockEKycProvider in SellersModule
  - AIVY_AI_MODERATION_PROVIDER → MockAivyAiModerationProvider in ModerationModule
- Services inject providers via tokens, enabling:
  - Easy substitution of real providers in production
  - Isolation of external concerns behind interfaces
- No circular dependencies are evident among the modules analyzed.

```mermaid
graph LR
SellersModule --> |"provide EKYC_PROVIDER"| EKycProvider["EKycProvider"]
ModerationModule --> |"provide AIVY_AI_MODERATION_PROVIDER"| AivyProvider["AivyAiModerationProvider"]
SellersService["SellersService"] --> EKycProvider
ModerationService["ModerationService"] --> AivyProvider
```

**Diagram sources**
- [sellers.module.ts:17-20](file://apps/api/src/modules/sellers/sellers.module.ts#L17-L20)
- [moderation.module.ts:15-18](file://apps/api/src/modules/moderation/moderation.module.ts#L15-L18)
- [sellers.service.ts:33](file://apps/api/src/modules/sellers/sellers.service.ts#L33)
- [moderation.service.ts:16](file://apps/api/src/modules/moderation/moderation.service.ts#L16)

**Section sources**
- [sellers.module.ts:17-20](file://apps/api/src/modules/sellers/sellers.module.ts#L17-L20)
- [moderation.module.ts:15-18](file://apps/api/src/modules/moderation/moderation.module.ts#L15-L18)
- [sellers.service.ts:33](file://apps/api/src/modules/sellers/sellers.service.ts#L33)
- [moderation.service.ts:16](file://apps/api/src/modules/moderation/moderation.service.ts#L16)

## Performance Considerations
- Rate limiting:
  - Redis-backed rate limiter with graceful degradation to local counters when Redis is unavailable.
  - Verify endpoint uses a rate limit guard configured via environment variables.
- Recommendations:
  - Prefer Redis for distributed rate limiting in production.
  - Tune window and limit values per endpoint based on traffic patterns.
  - Monitor rate limiter errors and adjust thresholds dynamically.

**Section sources**
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [redis-rate-limit.service.ts:41-55](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L41-L55)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)

## Troubleshooting Guide
- Authentication and authorization:
  - Firebase Admin SDK initialization supports ADC and explicit service account JSON.
  - Auth guard validates Firebase ID tokens and supports an optional insecure bypass for development.
- Common issues:
  - Missing or invalid Authorization header
  - Invalid or expired Firebase token
  - User not registered in the platform
  - Missing or invalid environment variables for Firebase credentials
- Remediation:
  - Ensure Firebase credentials are configured appropriately for the environment.
  - In development, ALLOW_INSECURE_AUTH_HEADERS can be enabled only when NODE_ENV is not production.
  - Verify that the service account has the required IAM roles for Cloud Run.

**Section sources**
- [firebase-admin.provider.ts:6-33](file://packages/auth-core/src/firebase-admin.provider.ts#L6-L33)
- [firebase-auth.guard.ts:41-90](file://packages/auth-core/src/firebase-auth.guard.ts#L41-L90)
- [PRODUCTION_DEPLOY.md:31-38](file://docs/PRODUCTION_DEPLOY.md#L31-L38)

## Conclusion
The IVS Trust Platform employs a clean adapter pattern to integrate with external services:
- eKYC and AI moderation providers are abstracted behind interfaces and injected via DI tokens.
- Real-world deployments can swap mock providers for production-grade implementations without changing service logic.
- Compliance tracing and audit logging provide strong observability.
- Rate limiting and authentication guards protect the platform while remaining configurable and environment-aware.

## Appendices

### Configuration Examples and Authentication Methods
- Environment variables for production deployment:
  - Database, Redis, JWT secrets, QR HMAC keys, Firebase project ID, and CORS origins.
- Firebase Admin credential strategies:
  - ADC on Cloud Run (recommended) or explicit service account JSON.

**Section sources**
- [docker-compose.yml:44-50](file://docker-compose.yml#L44-L50)
- [docker-compose.yml:64-72](file://docker-compose.yml#L64-L72)
- [PRODUCTION_DEPLOY.md:15-29](file://docs/PRODUCTION_DEPLOY.md#L15-L29)
- [PRODUCTION_DEPLOY.md:31-38](file://docs/PRODUCTION_DEPLOY.md#L31-L38)

### Error Handling Strategies
- KYC:
  - Validation of submission eligibility and lifecycle transitions.
  - Structured audit events on state changes.
- Moderation:
  - Validation of expected case status before transitions.
  - Decision steps capture provider metadata and outcomes.
- Compliance:
  - Throws NotFoundException for missing entities; otherwise aggregates related data and returns sanitized summaries.

**Section sources**
- [sellers.service.ts:140-142](file://apps/api/src/modules/sellers/sellers.service.ts#L140-L142)
- [sellers.service.ts:289-321](file://apps/api/src/modules/sellers/sellers.service.ts#L289-L321)
- [moderation.service.ts:297-319](file://apps/api/src/modules/moderation/moderation.service.ts#L297-L319)
- [moderation.service.ts:33-35](file://apps/api/src/modules/moderation/moderation.service.ts#L33-L35)

### Service Discovery and Fallback Mechanisms
- Provider binding:
  - Modules bind tokens to provider implementations; swapping providers is a configuration change.
- Fallback:
  - Redis rate limiter falls back to local counters when Redis is unavailable.
- Monitoring:
  - Audit logs are appended on key actions for traceability and compliance.

**Section sources**
- [sellers.module.ts:17-20](file://apps/api/src/modules/sellers/sellers.module.ts#L17-L20)
- [moderation.module.ts:15-18](file://apps/api/src/modules/moderation/moderation.module.ts#L15-L18)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [compliance.service.ts:251-258](file://apps/api/src/modules/compliance/compliance.service.ts#L251-L258)