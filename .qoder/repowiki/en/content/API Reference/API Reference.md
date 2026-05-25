# API Reference

<cite>
**Referenced Files in This Document**
- [main.ts](file://apps/api/src/main.ts)
- [auth.module.ts](file://apps/api/src/modules/auth/auth.module.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [index.ts](file://packages/shared-types/src/index.ts)
- [health.controller.ts](file://apps/api/src/modules/health/health.controller.ts)
- [products.controller.ts](file://apps/api/src/modules/products/products.controller.ts)
- [sellers.controller.ts](file://apps/api/src/modules/sellers/sellers.controller.ts)
- [admin-qr-dashboard.controller.ts](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts)
- [admin-compliance.controller.ts](file://apps/api/src/modules/compliance/admin-compliance.controller.ts)
- [api-contract.md](file://docs/api-contract.md)
- [qr-security-model.md](file://docs/qr-security-model.md)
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
This document describes the IVS Trust Platform RESTful APIs. It covers public verification, product management, seller onboarding, and administrative dashboards. For each endpoint, you will find HTTP methods, URL patterns, request/response schemas, authentication requirements, and error codes. It also documents rate limiting, security headers, CORS configuration, versioning, backward compatibility, deprecation policies, practical curl examples, SDK integration patterns, common usage scenarios, and troubleshooting guidance.

## Project Structure
The API server is implemented as a NestJS application. Controllers are grouped by domain (verification, products, sellers, admin, compliance, health). Authentication is handled centrally via Firebase Auth guards and role checks. CORS is configured at startup based on environment variables.

```mermaid
graph TB
subgraph "API Server"
MAIN["main.ts"]
AUTH["AuthModule<br/>auth.module.ts"]
VERIFY["VerifyController<br/>verify.controller.ts"]
PRODUCTS["ProductsController<br/>products.controller.ts"]
SELLERS["SellersController<br/>sellers.controller.ts"]
ADMIN_DASH["AdminQrDashboardController<br/>admin-qr-dashboard.controller.ts"]
ADMIN_COMP["AdminComplianceController<br/>admin-compliance.controller.ts"]
HEALTH["HealthController<br/>health.controller.ts"]
end
MAIN --> AUTH
MAIN --> VERIFY
MAIN --> PRODUCTS
MAIN --> SELLERS
MAIN --> ADMIN_DASH
MAIN --> ADMIN_COMP
MAIN --> HEALTH
```

**Diagram sources**
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [products.controller.ts:1-113](file://apps/api/src/modules/products/products.controller.ts#L1-L113)
- [sellers.controller.ts:1-54](file://apps/api/src/modules/sellers/sellers.controller.ts#L1-L54)
- [admin-qr-dashboard.controller.ts:1-257](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L1-L257)
- [admin-compliance.controller.ts:1-53](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L1-L53)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

**Section sources**
- [main.ts:1-28](file://apps/api/src/main.ts#L1-L28)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)

## Core Components
- Public verification endpoint: GET /v1/verify/:publicCode
- Product management endpoints under /v1:
  - POST /v1/products
  - GET /v1/products/:id
  - PATCH /v1/products/:id
  - POST /v1/products/:id/submit
  - POST /v1/products/:id/skus
  - POST /v1/products/:id/batches
  - POST /v1/products/:id/documents
  - GET /v1/sellers/me/products
  - POST /v1/sellers/me/products/:productId/qr-batches/request
- Seller onboarding endpoints under /v1/sellers:
  - POST /v1/sellers/register
  - GET /v1/sellers/me
  - PATCH /v1/sellers/me/profile
  - POST /v1/sellers/me/kyc/submit
  - GET /v1/sellers/me/kyc
- Administrative dashboards under /v1/admin:
  - GET /v1/admin/qr/dashboard
  - GET /v1/admin/qr/enterprises
  - GET /v1/admin/qr/verification-logs
  - GET /v1/admin/qr/suspicious-alerts
  - PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
  - GET /v1/admin/qr/export
  - GET /v1/admin/compliance/qr-batches/:id/trace
  - GET /v1/admin/compliance/print-jobs/:id/audit
  - GET /v1/admin/compliance/qr-codes/:publicCode/trace
  - GET /v1/admin/compliance/sellers/:sellerId/qr-summary
  - GET /v1/admin/compliance/products/:productId/qr-summary
- Health check: GET /health

**Section sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [products.controller.ts:6-112](file://apps/api/src/modules/products/products.controller.ts#L6-L112)
- [sellers.controller.ts:6-53](file://apps/api/src/modules/sellers/sellers.controller.ts#L6-L53)
- [admin-qr-dashboard.controller.ts:7-256](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L7-L256)
- [admin-compliance.controller.ts:7-52](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L7-L52)
- [health.controller.ts:4-11](file://apps/api/src/modules/health/health.controller.ts#L4-L11)

## Architecture Overview
The API enforces authentication and role-based access control globally. Public endpoints (e.g., verification) are marked accordingly. Admin endpoints require OWNER or ADMIN roles. Rate limiting is enforced for verification requests. CORS is enabled based on configured origins.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Guard as "FirebaseAuth & Roles Guards"
participant Verify as "VerifyController"
participant RL as "VerifyRateLimitGuard"
participant QrSvc as "QrCoreService"
participant Scan as "ScanService"
Client->>Verify : "GET /v1/verify/ : publicCode"
Verify->>RL : "Check rate limit"
RL-->>Verify : "Allowed/Denied"
Verify->>QrSvc : "verifyQrCodeDetailed(publicCode)"
QrSvc-->>Verify : "Verification details"
Verify->>Scan : "recordVerifyScan(...)"
Scan-->>Verify : "Scan log"
Verify-->>Client : "PublicVerifyResponse"
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [qr-core.service.ts:284-417](file://packages/qr-core/src/qr-core.service.ts#L284-L417)

**Section sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)
- [verify-rate-limit.guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L1-L35)

## Detailed Component Analysis

### Public Verification API
- Method and Path: GET /v1/verify/:publicCode
- Authentication: Public (no auth required)
- Rate Limiting: Yes, per-IP sliding window
- Description: Verifies a QR code using server-side state and signatures, applies lifecycle rules, records scans, and optionally triggers anti-clone checks.

Parameters
- Path parameter
  - publicCode (string, required): Non-sensitive public QR identifier

Request headers
- Accept: application/json
- Optional privacy headers (trusted server-side):
  - X-Consent-GPS: true (to include optional GPS in logs)
  - X-User-Id: authenticated user id for server-side context

Response schemas
- Success (application/json)
  - result: Enum ["GENUINE", "SUSPECT", "INVALID", "VOIDED", "EXPIRED"]
  - productSummary: object (optional)
    - name: string
    - brand: string
    - skuCode: string
    - batchCode: string
    - publicRef: string
  - sellerSummary: object (optional)
    - displayName: string
    - verified: boolean
    - publicRef: string
  - warningMessage: string | null
  - supportAction: string | null
- Error responses
  - 429 Too Many Requests: Rate limit exceeded
  - 400 Bad Request: Malformed request (if applicable)
  - 500 Internal Server Error: Server failure

Behavior highlights
- Uses server-side QR state and HMAC verification
- Applies lifecycle transitions (e.g., ACTIVATED → GENUINE)
- Records scan logs and may append risk events for anti-clone alerts
- Returns only sanitized public fields

curl example
- curl -s "https://your-api.example.com/v1/verify/ABC123XYZ"

SDK integration pattern
- Initialize SDK with base URL pointing to /v1
- Call GET /v1/verify/:publicCode
- Inspect result and show localized warningMessage/supportAction
- On SUSPECT, guide users to open a support case

Common usage scenarios
- In-store verification: scan QR and display product/seller info
- E-commerce: verify authenticity before delivery
- Consumer app: show authenticity status and guidance

Security and privacy
- IP hash and device fingerprint are recorded in scan logs
- Client identity headers are not trusted as user identity

**Section sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [qr-core.service.ts:284-417](file://packages/qr-core/src/qr-core.service.ts#L284-L417)
- [index.ts:175-181](file://packages/shared-types/src/index.ts#L175-L181)
- [api-contract.md:3-60](file://docs/api-contract.md#L3-L60)
- [qr-security-model.md:50-86](file://docs/qr-security-model.md#L50-L86)

### Product Management APIs
- Base Path: /v1
- Authentication: Requires authenticated user (guards applied at controller level via AuthModule)
- Description: Full CRUD for products, SKUs, batches, documents, and QR batch requests

Endpoints
- POST /v1/products
  - Purpose: Create a product
  - Body: code, name, brand, category, description, publicRef
- GET /v1/products/:id
  - Purpose: Retrieve product details for seller
- PATCH /v1/products/:id
  - Purpose: Partially update product
  - Body: patch fields
- POST /v1/products/:id/submit
  - Purpose: Submit product for moderation
- POST /v1/products/:id/skus
  - Purpose: Add SKU to product
  - Body: skuCode, name, attributes
- POST /v1/products/:id/batches
  - Purpose: Add production batch
  - Body: skuId, batchCode, quantity, usesSerials, serialNos, producedAt, expiresAt
- POST /v1/products/:id/documents
  - Purpose: Attach supporting documents
  - Body: documentType, storageKey, checksum, metadata
- GET /v1/sellers/me/products
  - Purpose: List products for current seller
- POST /v1/sellers/me/products/:productId/qr-batches/request
  - Purpose: Request QR batches for a product
  - Body: productBatchId or batchId, quantity, serialNos

curl examples
- curl -s -X POST "https://your-api.example.com/v1/products" -d '{"code":"PROD-001","name":"Example","brand":"Brand"}'
- curl -s "https://your-api.example.com/v1/sellers/me/products"

SDK integration pattern
- Use authenticated client
- Build product hierarchy: product → skus → batches
- Submit product for moderation after finalization
- Request QR batches after batch creation

Common usage scenarios
- Seller onboarding: create product catalog
- Batch management: add production batches and serial numbers
- Document upload: attach certificates or compliance documents

**Section sources**
- [products.controller.ts:6-112](file://apps/api/src/modules/products/products.controller.ts#L6-L112)

### Seller Onboarding APIs
- Base Path: /v1/sellers
- Authentication: Requires authenticated user
- Description: Register as a seller, manage profile, and submit KYC

Endpoints
- POST /v1/sellers/register
  - Body: code, displayName, profile
- GET /v1/sellers/me
  - Purpose: Get current seller profile
- PATCH /v1/sellers/me/profile
  - Body: profile fields to update
- POST /v1/sellers/me/kyc/submit
  - Body: documents[]
- GET /v1/sellers/me/kyc
  - Purpose: Retrieve current KYC status

curl examples
- curl -s -X POST "https://your-api.example.com/v1/sellers/register" -d '{"code":"SELLER-001","displayName":"Acme Inc.","profile":{"website":"acme.example.com"}}'

SDK integration pattern
- After registration, poll KYC status until approved
- Update profile incrementally as branding evolves

Common usage scenarios
- New seller signup and initial profile setup
- KYC submission and status tracking

**Section sources**
- [sellers.controller.ts:6-53](file://apps/api/src/modules/sellers/sellers.controller.ts#L6-L53)

### Administrative Interfaces
- Base Path: /v1/admin
- Authentication: Requires authenticated user with OWNER or ADMIN role
- Description: Admin dashboard, compliance tracing, and audit views

Endpoints
- GET /v1/admin/qr/dashboard
  - Purpose: System overview metrics
- GET /v1/admin/qr/enterprises
  - Query: search, status, page, limit, sort, direction
- GET /v1/admin/qr/verification-logs
  - Query: page, limit
- GET /v1/admin/qr/suspicious-alerts
  - Query: status, page, limit
- PATCH /v1/admin/qr/suspicious-alerts/:id/resolve
  - Body: status ("RESOLVED" | "DISMISSED"), note (optional)
- GET /v1/admin/qr/export
  - Purpose: Export summary statistics
- GET /v1/admin/compliance/qr-batches/:id/trace
- GET /v1/admin/compliance/print-jobs/:id/audit
- GET /v1/admin/compliance/qr-codes/:publicCode/trace
- GET /v1/admin/compliance/sellers/:sellerId/qr-summary
- GET /v1/admin/compliance/products/:productId/qr-summary

curl examples
- curl -s "https://your-api.example.com/v1/admin/qr/dashboard"
- curl -s "https://your-api.example.com/v1/admin/qr/enterprises?page=1&limit=20"

SDK integration pattern
- Use admin client with OWNER or ADMIN role
- Resolve suspicious alerts with notes
- Export summaries for reporting

Common usage scenarios
- Monitor system health and suspicious activity
- Investigate QR batches and print jobs
- Audit seller/product QR issuance and verification trends

**Section sources**
- [admin-qr-dashboard.controller.ts:7-256](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L7-L256)
- [admin-compliance.controller.ts:7-52](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L7-L52)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)

### Health Check
- Method and Path: GET /health
- Authentication: Public
- Response: { status: "ok", timestamp: string }

curl example
- curl -s "https://your-api.example.com/health"

**Section sources**
- [health.controller.ts:4-11](file://apps/api/src/modules/health/health.controller.ts#L4-L11)

## Dependency Analysis
The API relies on centralized authentication and role guards, global CORS configuration, and domain-specific services.

```mermaid
graph LR
Client["Client"] --> Verify["VerifyController"]
Client --> Products["ProductsController"]
Client --> Sellers["SellersController"]
Client --> AdminDash["AdminQrDashboardController"]
Client --> AdminComp["AdminComplianceController"]
Verify --> RL["VerifyRateLimitGuard"]
Verify --> QrSvc["QrCoreService"]
Verify --> Scan["ScanService"]
Products --> Auth["AuthModule"]
Sellers --> Auth
AdminDash --> Auth
AdminComp --> Auth
```

**Diagram sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [verify-rate-limit.guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L1-L35)
- [qr-core.service.ts:284-417](file://packages/qr-core/src/qr-core.service.ts#L284-L417)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)

**Section sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [main.ts:7-14](file://apps/api/src/main.ts#L7-L14)

## Performance Considerations
- Verification rate limiting: per-IP sliding window configurable via environment variables
- Anti-clone scan frequency: Redis-backed counters with window and max-scans thresholds
- Bulk admin queries: pagination via page/limit with capped limit
- Concurrency: Anti-clone logic uses distributed locks to avoid race conditions

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions
- 401/403 Unauthorized or insufficient permissions
  - Ensure bearer token is present and user has required roles for admin endpoints
- 403 OWNER or ADMIN role required
  - Confirm user has OWNER or ADMIN role
- 404 Not Found
  - Verify resource IDs and endpoint paths
- 429 Too Many Requests
  - Respect rate limit windows; reduce client-side polling
- CORS errors
  - Ensure FRONTEND_ORIGINS includes your client origin; credentials enabled
- Unexpected result values
  - Check QR status transitions and lifecycle rules
  - Review warningMessage and supportAction guidance

**Section sources**
- [admin.guard.ts:10-20](file://apps/api/src/modules/admin/admin.guard.ts#L10-L20)
- [verify-rate-limit.guard.ts:23-25](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L23-L25)
- [main.ts:9-14](file://apps/api/src/main.ts#L9-L14)

## Conclusion
The IVS Trust Platform provides a secure, auditable, and scalable set of RESTful APIs for QR verification, product and seller management, and administrative oversight. Public verification prioritizes safety and privacy, while admin interfaces enable monitoring and compliance. Follow the documented endpoints, authentication, rate limits, and CORS configuration to integrate reliably.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Authentication and Authorization
- Authentication: Firebase Auth guards
- Roles: OWNER, ADMIN for admin endpoints
- Public endpoints: No auth required

**Section sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [admin.guard.ts:14-20](file://apps/api/src/modules/admin/admin.guard.ts#L14-L20)

### Rate Limiting Policies
- Endpoint: GET /v1/verify/:publicCode
- Mechanism: Sliding window per client IP
- Environment variables:
  - RATE_LIMIT_WINDOW_SECONDS or RATE_LIMIT_VERIFY_WINDOW_SECONDS
  - RATE_LIMIT_MAX_REQUESTS or RATE_LIMIT_VERIFY_MAX_REQUESTS
- Behavior: Returns 429 when exceeded

**Section sources**
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)

### Security Headers and Privacy
- Privacy headers accepted server-side:
  - X-Consent-GPS: true (optional GPS inclusion)
  - X-User-Id: authenticated user id for server-side context
- Client identity headers are not trusted as user identity
- Scan logs include hashed IP and device fingerprint

**Section sources**
- [api-contract.md:47-60](file://docs/api-contract.md#L47-L60)
- [qr-security-model.md:76-76](file://docs/qr-security-model.md#L76-L76)

### CORS Configuration
- Enabled when FRONTEND_ORIGINS is set
- Credentials allowed when enabled
- Origin list parsed from comma-separated values

**Section sources**
- [main.ts:7-14](file://apps/api/src/main.ts#L7-L14)
- [main.ts:20-25](file://apps/api/src/main.ts#L20-L25)

### API Versioning and Backward Compatibility
- Versioning: /v1 base path
- Backward compatibility: No breaking changes within /v1; future major versions will introduce new base paths
- Deprecation: Not applicable for /v1 yet; announcements will precede removal

**Section sources**
- [verify.controller.ts:13-13](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L13)
- [products.controller.ts:6-6](file://apps/api/src/modules/products/products.controller.ts#L6-L6)
- [sellers.controller.ts:6-6](file://apps/api/src/modules/sellers/sellers.controller.ts#L6-L6)
- [admin-qr-dashboard.controller.ts:7-7](file://apps/api/src/modules/admin/admin-qr-dashboard.controller.ts#L7-L7)
- [admin-compliance.controller.ts:7-7](file://apps/api/src/modules/compliance/admin-compliance.controller.ts#L7-L7)

### Request and Response Schemas
- PublicVerifyResponse
  - result: Enum ["GENUINE", "SUSPECT", "INVALID", "VOIDED", "EXPIRED"]
  - productSummary: { name, brand, skuCode, batchCode, publicRef }
  - sellerSummary: { displayName, verified, publicRef }
  - warningMessage: string | null
  - supportAction: string | null

**Section sources**
- [index.ts:175-181](file://packages/shared-types/src/index.ts#L175-L181)
- [qr-core.service.ts:384-417](file://packages/qr-core/src/qr-core.service.ts#L384-L417)

### Error Codes
- 401 Unauthorized: Missing or invalid auth
- 403 Forbidden: Insufficient roles for admin endpoints
- 404 Not Found: Unknown resource
- 429 Too Many Requests: Rate limit exceeded
- 500 Internal Server Error: Server failure

**Section sources**
- [admin.guard.ts:10-20](file://apps/api/src/modules/admin/admin.guard.ts#L10-L20)
- [verify-rate-limit.guard.ts:23-25](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L23-L25)