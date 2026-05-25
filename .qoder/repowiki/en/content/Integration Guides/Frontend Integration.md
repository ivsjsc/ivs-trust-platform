# Frontend Integration

<cite>
**Referenced Files in This Document**
- [frontend-integration-guide.md](file://docs/frontend-integration-guide.md)
- [README.md](file://README.md)
- [main.ts](file://apps/api/src/main.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [seller-qr.controller.ts](file://apps/api/src/modules/sellers/seller-qr.controller.ts)
- [products.controller.ts](file://apps/api/src/modules/products/products.controller.ts)
- [auth.module.ts](file://apps/api/src/modules/auth/auth.module.ts)
- [qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [shared-types/index.ts](file://packages/shared-types/src/index.ts)
- [qr-core/index.ts](file://packages/qr-core/src/index.ts)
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
This document provides comprehensive frontend integration guidance for the IVS Trust Platform. It covers API base URL configuration, CORS origin setup, domain mapping for frontend domains, QR verification implementation patterns, safe data exposure practices, error handling strategies, client authentication, API consumption patterns, and real-time communication approaches. Practical examples illustrate QR display and verification flows, along with security best practices and debugging techniques tailored for frontend developers building QR verification systems.

## Project Structure
The IVS Trust Platform is a NestJS monorepo with a dedicated API application and supporting packages. For frontend integration, the most relevant areas are:
- API application entrypoint and CORS configuration
- QR verification endpoint and guards
- Authentication module integrating Firebase Auth
- Shared types defining safe verification response structures
- Seller and product APIs used by authenticated frontend clients

```mermaid
graph TB
subgraph "API Application"
MAIN["main.ts<br/>CORS setup"]
VERIFY_CTRL["verify.controller.ts<br/>GET /v1/verify/:publicCode"]
RATELIMIT["verify-rate-limit.guard.ts<br/>Rate limiting"]
ANTI["anti-clone-scan-counter.service.ts<br/>Redis-based counters"]
SCAN["scan.service.ts<br/>Scan logging & privacy hashing"]
AUTH["auth.module.ts<br/>Firebase Auth + Roles"]
TOKENS["qr-core.tokens.ts<br/>DI tokens"]
end
subgraph "Shared Types"
TYPES["shared-types/index.ts<br/>PublicVerifyResponse, enums"]
end
subgraph "Seller & Product APIs"
SELLER["seller-qr.controller.ts<br/>Seller dashboard, batches, logs"]
PRODUCTS["products.controller.ts<br/>Products CRUD, QR batch requests"]
end
MAIN --> VERIFY_CTRL
VERIFY_CTRL --> RATELIMIT
VERIFY_CTRL --> ANTI
VERIFY_CTRL --> SCAN
VERIFY_CTRL --> TYPES
AUTH --> SELLER
AUTH --> PRODUCTS
TOKENS --> VERIFY_CTRL
```

**Diagram sources**
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [verify-rate-limit.guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L1-L35)
- [anti-clone-scan-counter.service.ts:1-139](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L1-L139)
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [shared-types/index.ts:1-182](file://packages/shared-types/src/index.ts#L1-L182)
- [seller-qr.controller.ts:1-289](file://apps/api/src/modules/sellers/seller-qr.controller.ts#L1-L289)
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)

**Section sources**
- [README.md:1-42](file://README.md#L1-L42)
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)

## Core Components
- API Base URL and Domain Mapping
  - Production API base URL is configured via the API application’s environment variable and exposed to frontend clients.
  - Frontend domain-to-host mappings are documented for production deployments.
- CORS Origins
  - The API reads allowed origins from an environment variable and enables CORS with credentials when configured.
- QR Verification Endpoint
  - Public verification endpoint returns a safe response structure without exposing internal secrets.
  - Rate limiting guard protects against abuse.
  - Anti-clone scanning and anomaly detection can mark QRs as suspect and log risk events.
- Authentication and Authorization
  - Firebase Auth integration with role-based guards for seller-facing APIs.
- Safe Data Exposure
  - Public verification responses exclude sensitive token material and HMAC metadata.

**Section sources**
- [frontend-integration-guide.md:1-44](file://docs/frontend-integration-guide.md#L1-L44)
- [main.ts:7-14](file://apps/api/src/main.ts#L7-L14)
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [auth.module.ts:52-70](file://apps/api/src/modules/auth/auth.module.ts#L52-L70)
- [shared-types/index.ts:175-182](file://packages/shared-types/src/index.ts#L175-L182)

## Architecture Overview
The frontend integrates with the platform through:
- Public verification via GET /v1/verify/:publicCode
- Authenticated seller APIs under /v1/sellers/me and /v1/products
- CORS-enabled API with rate limits and anomaly detection

```mermaid
sequenceDiagram
participant FE as "Frontend Client"
participant API as "NestJS API"
participant Guard as "VerifyRateLimitGuard"
participant Ctrl as "VerifyController"
participant Anti as "AntiCloneScanCounterService"
participant Scan as "ScanService"
FE->>API : "GET /v1/verify/{publicCode}"
API->>Guard : "CanActivate()"
Guard-->>API : "allowed/denied"
API->>Ctrl : "verify(publicCode)"
Ctrl->>Anti : "recordScan(publicCode, qrCodeId)"
Anti-->>Ctrl : "result"
Ctrl->>Scan : "recordVerifyScan(context)"
Scan-->>Ctrl : "log"
Ctrl-->>FE : "PublicVerifyResponse"
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)

## Detailed Component Analysis

### API Base URL and Domain Mapping
- Production API base URL is documented and exposed via the API’s environment configuration.
- Frontend domains map to specific hosting targets for production.

Implementation highlights:
- API base URL is configured in the API application and consumed by frontend clients.
- Domain mappings define which frontend host serves which domain.

**Section sources**
- [frontend-integration-guide.md:12-18](file://docs/frontend-integration-guide.md#L12-L18)
- [frontend-integration-guide.md:3-10](file://docs/frontend-integration-guide.md#L3-L10)

### CORS Origin Setup
- The API parses a comma-separated list of origins from an environment variable and enables CORS with credentials when present.
- Required origins are documented for production.

Operational notes:
- Ensure the frontend origin matches one of the allowed origins.
- Credentials must be enabled for authenticated flows.

**Section sources**
- [main.ts:7-14](file://apps/api/src/main.ts#L7-L14)
- [frontend-integration-guide.md:22-39](file://docs/frontend-integration-guide.md#L22-L39)

### QR Verification Implementation Patterns
- Endpoint: GET /v1/verify/:publicCode
- Response: PublicVerifyResponse containing safe fields only.
- Risk handling: Anti-clone logic can mark QRs as suspect and emit risk events.
- Logging: Scan logs capture sanitized request context with privacy hashing.

```mermaid
flowchart TD
Start(["Verify Request"]) --> Parse["Parse publicCode"]
Parse --> RateLimit["RateLimitGuard check"]
RateLimit --> |Allowed| Verify["qrCoreService.verifyQrCodeDetailed"]
RateLimit --> |Denied| Deny["429 Too Many Requests"]
Verify --> Eligible{"Eligible for frequency check?"}
Eligible --> |No| Log["recordVerifyScan"]
Eligible --> |Yes| Anti["AntiCloneScanCounterService.recordScan"]
Anti --> Exceeded{"Exceeded threshold?"}
Exceeded --> |No| Log
Exceeded --> |Yes| Mark["markSuspect + risk event"]
Log --> Return["Return PublicVerifyResponse"]
Mark --> Return
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit-guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)

**Section sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [shared-types/index.ts:175-182](file://packages/shared-types/src/index.ts#L175-L182)

### Safe Data Exposure Practices
- PublicVerifyResponse excludes sensitive token material, HMAC metadata, product hashes, and raw operational secrets.
- Request context is sanitized and hashed for privacy before logging.

Recommendations:
- Never persist or transmit unsafe fields.
- Treat QR token material as secrets; only expose public verification results.

**Section sources**
- [frontend-integration-guide.md:41-44](file://docs/frontend-integration-guide.md#L41-L44)
- [shared-types/index.ts:175-182](file://packages/shared-types/src/index.ts#L175-L182)
- [scan.service.ts:55-57](file://apps/api/src/modules/scan/scan.service.ts#L55-L57)

### Frontend Client Authentication and Authorization
- Firebase Auth integration provides user resolution and role assignment.
- Role guards restrict access to seller-specific endpoints.
- User resolver links Firebase UID to platform user, roles, and seller association.

```mermaid
classDiagram
class AuthModule {
+FirebaseAuthGuard
+RolesGuard
+USER_RESOLVER
}
class FirebaseAuthGuard {
+canActivate()
}
class RolesGuard {
+canActivate()
}
class UserResolver {
+resolve(firebaseUid)
}
AuthModule --> FirebaseAuthGuard : "provides"
AuthModule --> RolesGuard : "provides"
AuthModule --> UserResolver : "provides"
```

**Diagram sources**
- [auth.module.ts:52-70](file://apps/api/src/modules/auth/auth.module.ts#L52-L70)

**Section sources**
- [auth.module.ts:12-50](file://apps/api/src/modules/auth/auth.module.ts#L12-L50)
- [auth.module.ts:52-70](file://apps/api/src/modules/auth/auth.module.ts#L52-L70)

### API Consumption Patterns
- Public verification: GET /v1/verify/:publicCode
- Seller dashboard: GET /v1/sellers/me/dashboard
- QR batch listing: GET /v1/sellers/me/qr-batches
- Batch creation: POST /v1/sellers/me/qr-batches
- Batch retrieval: GET /v1/sellers/me/qr-batches/:id
- Print file export: GET /v1/sellers/me/qr-batches/:id/print-file
- Verification logs: GET /v1/sellers/me/verification-logs
- Suspicious alerts: GET /v1/sellers/me/suspicious-alerts
- Printer profile: GET /v1/sellers/me/printer-profile
- Product CRUD and QR batch requests: POST /v1/products, GET /v1/products/:id, PATCH /v1/products/:id, POST /v1/products/:id/submit, POST /v1/products/:id/skus, POST /v1/products/:id/batches, POST /v1/products/:id/documents, GET /v1/sellers/me/products, POST /v1/sellers/me/products/:productId/qr-batches/request

**Section sources**
- [seller-qr.controller.ts:32-287](file://apps/api/src/modules/sellers/seller-qr.controller.ts#L32-L287)
- [products.controller.ts:10-112](file://apps/api/src/modules/products/products.controller.ts#L10-L112)

### Real-Time Communication Approaches
- The repository does not expose WebSocket or real-time transport endpoints.
- Recommendation: Use polling or server-sent events for alert delivery; avoid long-polling for high-frequency updates.
- For live dashboards, implement periodic fetch of suspicious alerts and verification logs.

[No sources needed since this section provides general guidance]

### Practical Examples

#### Example: QR Display and Verification Flow
- Display QR public code to the user.
- Call GET /v1/verify/:publicCode to retrieve PublicVerifyResponse.
- Render result and optional warning/support action.
- On risk events, surface messages and suggest actions.

```mermaid
sequenceDiagram
participant UI as "Frontend UI"
participant API as "VerifyController"
participant Guard as "VerifyRateLimitGuard"
participant Anti as "AntiCloneScanCounterService"
participant Scan as "ScanService"
UI->>API : "GET /v1/verify/{publicCode}"
API->>Guard : "check rate limit"
Guard-->>API : "allow/deny"
API->>Anti : "recordScan"
Anti-->>API : "result"
API->>Scan : "recordVerifyScan"
Scan-->>API : "log"
API-->>UI : "PublicVerifyResponse"
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit-guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)

#### Example: Seller Dashboard and Batch Management
- Authenticate via Firebase; obtain roles.
- Fetch dashboard metrics and QR batches.
- Create QR batches and export print files.

**Section sources**
- [seller-qr.controller.ts:32-170](file://apps/api/src/modules/sellers/seller-qr.controller.ts#L32-L170)

### Security Best Practices
- Use HTTPS-only origins and enforce TLS.
- Do not expose QR token material or HMAC metadata to the frontend.
- Sanitize and hash PII-like context fields in scan logs.
- Enforce rate limits and monitor suspicious scan patterns.
- Validate CORS origins precisely and avoid wildcard origins.

**Section sources**
- [frontend-integration-guide.md:41-44](file://docs/frontend-integration-guide.md#L41-L44)
- [scan.service.ts:55-57](file://apps/api/src/modules/scan/scan.service.ts#L55-L57)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:109-121](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L109-L121)

## Dependency Analysis
The frontend interacts primarily with:
- Public verification endpoint
- Authenticated seller APIs
- Shared verification response types

```mermaid
graph LR
FE["Frontend"] --> VERIFY["/v1/verify/:publicCode"]
FE --> SELLER["/v1/sellers/me/*"]
FE --> PRODUCTS["/v1/products/*"]
VERIFY --> TYPES["PublicVerifyResponse"]
SELLER --> AUTH["Firebase Auth + Roles"]
PRODUCTS --> AUTH
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [seller-qr.controller.ts:17-23](file://apps/api/src/modules/sellers/seller-qr.controller.ts#L17-L23)
- [products.controller.ts:6-8](file://apps/api/src/modules/products/products.controller.ts#L6-L8)
- [shared-types/index.ts:175-182](file://packages/shared-types/src/index.ts#L175-L182)
- [auth.module.ts:52-70](file://apps/api/src/modules/auth/auth.module.ts#L52-L70)

**Section sources**
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [shared-types/index.ts:175-182](file://packages/shared-types/src/index.ts#L175-L182)

## Performance Considerations
- Rate limiting reduces load during spikes; tune window and limits per environment.
- Anti-clone counters rely on Redis; ensure availability and low latency.
- Pagination for seller dashboards and logs prevents large payloads.
- Prefer client-side caching for repeated verification results with appropriate TTL.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- CORS errors: Verify frontend origin matches allowed origins and credentials are enabled.
- 429 Too Many Requests: Implement exponential backoff and reduce polling frequency.
- Redis unavailability: Anti-clone suspect marking is skipped; monitor logs and restore Redis connectivity.
- Unexpected suspect marks: Review scan frequency thresholds and window settings.
- Authentication failures: Confirm Firebase ID token is attached and user resolver returns roles.

**Section sources**
- [main.ts:7-14](file://apps/api/src/main.ts#L7-L14)
- [verify-rate-limit.guard.ts:23-25](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L23-L25)
- [anti-clone-scan-counter.service.ts:72-75](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L75)
- [auth.module.ts:12-50](file://apps/api/src/modules/auth/auth.module.ts#L12-L50)

## Conclusion
This guide outlines how to integrate a frontend with the IVS Trust Platform, focusing on secure, performant, and reliable QR verification. By adhering to documented base URLs and origins, consuming only safe verification responses, enforcing authentication and rate limits, and following the provided flow diagrams, frontend teams can implement robust QR verification experiences aligned with the platform’s security model.

## Appendices

### Appendix A: API Endpoints Reference
- Public verification: GET /v1/verify/:publicCode
- Seller dashboard: GET /v1/sellers/me/dashboard
- QR batches: GET /v1/sellers/me/qr-batches, POST /v1/sellers/me/qr-batches, GET /v1/sellers/me/qr-batches/:id
- Print file: GET /v1/sellers/me/qr-batches/:id/print-file
- Logs and alerts: GET /v1/sellers/me/verification-logs, GET /v1/sellers/me/suspicious-alerts
- Printer profile: GET /v1/sellers/me/printer-profile
- Products: POST /v1/products, GET /v1/products/:id, PATCH /v1/products/:id, POST /v1/products/:id/submit, POST /v1/products/:id/skus, POST /v1/products/:id/batches, POST /v1/products/:id/documents, GET /v1/sellers/me/products, POST /v1/sellers/me/products/:productId/qr-batches/request

**Section sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [seller-qr.controller.ts:32-287](file://apps/api/src/modules/sellers/seller-qr.controller.ts#L32-L287)
- [products.controller.ts:10-112](file://apps/api/src/modules/products/products.controller.ts#L10-L112)