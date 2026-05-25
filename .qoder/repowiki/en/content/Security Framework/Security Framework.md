# Security Framework

<cite>
**Referenced Files in This Document**
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [request-sanitizer.ts](file://apps/api/src/modules/scan/request-sanitizer.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
- [auth.module.ts](file://apps/api/src/modules/auth/auth.module.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [qr-security-model.md](file://docs/qr-security-model.md)
- [app.module.ts](file://apps/api/src/app.module.ts)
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
This document describes the security framework of the IVS Trust Platform. It focuses on the multi-layered protection mechanisms around QR verification, including HMAC-based server-side verification, rate limiting, anti-clone scanning, privacy-preserving analytics, and administrative access controls. It also outlines security baselines, credential management, compliance logging, and operational hardening practices derived from the codebase.

## Project Structure
The security-relevant components are primarily located under the API application modules:
- QR core module orchestrates verification, rate limiting, and audit/logging.
- Scan module handles anti-clone counters, anomaly evaluation, and privacy-safe scan logging.
- Authentication and authorization guards enforce RBAC for administrative endpoints.
- Compliance module provides traceability and audit logging for regulatory needs.

```mermaid
graph TB
subgraph "API Application"
APP["AppModule"]
AUTH["AuthModule"]
QRCORE["QrCoreModule"]
SCAN["ScanModule"]
COMP["ComplianceModule"]
ADMIN["AdminModule"]
end
subgraph "QR Core"
VC["VerifyController"]
RL["RedisRateLimitService"]
VRLG["VerifyRateLimitGuard"]
end
subgraph "Scan"
ACS["AntiCloneScanCounterService"]
SFA["ScanFrequencyAnomalyService"]
SS["ScanService"]
RS["RequestSanitizer"]
end
subgraph "Auth"
AG["AdminGuard"]
AM["AuthModule"]
end
subgraph "Compliance"
CS["ComplianceService"]
end
APP --> AUTH
APP --> QRCORE
APP --> SCAN
APP --> COMP
APP --> ADMIN
QRCORE --> VC
QRCORE --> RL
QRCORE --> VRLG
SCAN --> ACS
SCAN --> SFA
SCAN --> SS
SCAN --> RS
AUTH --> AM
ADMIN --> AG
COMP --> CS
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [qr-core.module.ts:19-49](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L49)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)

## Core Components
- HMAC-based QR verification: The public verify endpoint reconstructs the payload server-side and validates the signature using environment-managed keys. See [qr-security-model.md:28-59](file://docs/qr-security-model.md#L28-L59).
- Rate limiting: IP-based sliding-window enforcement via Redis with graceful degradation to local counters.
- Anti-clone protection: Windowed scan counters with atomic increment and advisory locking to gate QR marking.
- Privacy-preserving scan analytics: IP and device fingerprint are hashed before persistence; GPS consent is required.
- Access control: Firebase Auth guard plus RBAC for admin endpoints; dedicated AdminGuard for OWNER/ADMIN roles.
- Compliance and audit: Centralized audit logging and compliance trace views for QR batches, print jobs, and QR codes.

**Section sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [redis-rate-limit.service.ts:1-57](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L1-L57)
- [verify-rate-limit-guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L1-L35)
- [anti-clone-scan-counter.service.ts:27-128](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L27-L128)
- [scan-frequency-anomaly.service.ts:15-31](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L15-L31)
- [scan.service.ts:8-58](file://apps/api/src/modules/scan/scan.service.ts#L8-L58)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)
- [admin.guard.ts:4-24](file://apps/api/src/modules/admin/admin.guard.ts#L4-L24)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [compliance.service.ts:10-259](file://apps/api/src/modules/compliance/compliance.service.ts#L10-L259)

## Architecture Overview
The verification flow enforces rate limits, performs server-side HMAC verification, applies anti-clone gating, records privacy-safe scans, and optionally emits risk events.

```mermaid
sequenceDiagram
participant C as "Client"
participant G as "VerifyRateLimitGuard"
participant VC as "VerifyController"
participant S as "QrCoreService"
participant ACS as "AntiCloneScanCounterService"
participant SS as "ScanService"
C->>G : "GET /v1/verify/ : publicCode"
G->>G : "consume(rate-limit : verify : {ip})"
G-->>C : "429 Too Many Requests"
G-->>VC : "allow"
VC->>S : "verifyQrCodeDetailed(publicCode)"
S-->>VC : "{response, qrStatus, qrCodeId}"
VC->>ACS : "recordScan({publicCode, qrCodeId})"
ACS-->>VC : "{exceeded, lockAcquired, ...}"
alt "exceeded and lock acquired"
VC->>S : "markSuspect(publicCode, reason)"
S-->>VC : "suspect QR"
end
VC->>SS : "recordVerifyScan({...})"
SS-->>VC : "scanLog"
opt "risk event emitted"
VC->>SS : "recordRiskEvent({scanLogId, ruleCode, ...})"
SS-->>VC : "riskEvent"
end
VC-->>C : "PublicVerifyResponse"
```

**Diagram sources**
- [verify-rate-limit-guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L10-L28)
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-52](file://apps/api/src/modules/scan/scan.service.ts#L12-L52)

## Detailed Component Analysis

### HMAC-Based QR Verification
- The public verify endpoint trusts only server-side state. It reconstructs the payload and verifies the HMAC signature using environment-managed keys. The response is sanitized to exclude sensitive fields.
- Security implications:
  - No client-supplied data influences verification outcome.
  - Signature verification prevents tampering and replay.
  - Product hash ensures integrity of referenced product metadata.

**Section sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [qr-security-model.md:28-59](file://docs/qr-security-model.md#L28-L59)

### Rate Limiting Mechanisms
- IP-based sliding window enforced per request path.
- Redis-backed counters with TTL; on Redis failure, falls back to local memory with a single in-process map.
- Guard reads environment variables for window and limit; returns HTTP 429 when exceeded.

```mermaid
flowchart TD
Start(["Request"]) --> ReadEnv["Read window and limit from env"]
ReadEnv --> GetIP["Resolve client IP"]
GetIP --> RLKey["Build rate-limit key"]
RLKey --> Consume["consume(key, limit, windowSeconds)"]
Consume --> Allowed{"Allowed?"}
Allowed --> |No| Block["Throw 429 Too Many Requests"]
Allowed --> |Yes| Next["Proceed to controller"]
```

**Diagram sources**
- [verify-rate-limit-guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L10-L28)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)

**Section sources**
- [verify-rate-limit-guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L1-L35)
- [redis-rate-limit.service.ts:1-57](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L1-L57)

### Anti-Clone Protection and Anomaly Detection
- Windowed scan counting per public code with atomic INCR and extended TTL.
- Advisory lock acquisition via SET NX EX to serialize suspect marking across instances.
- Deduplication key prevents multiple risk events per window.
- Anomaly evaluation compares observed count vs. configured thresholds.

```mermaid
flowchart TD
Enter(["recordScan"]) --> BuildKeys["Compute counterKey, lockKey, dedupeKey"]
BuildKeys --> Incr["INCR counterKey"]
Incr --> First{"First in window?"}
First --> |Yes| Expire["EXPIRE counterKey window*2"]
First --> |No| CheckMax{"count > maxScans?"}
Expire --> CheckMax
CheckMax --> |No| ReturnOK["Return {available:true, count}"]
CheckMax --> |Yes| TryLock["SET lockKey '1' NX EX window*2"]
TryLock --> ReturnSuspect["Return {exceeded:true, lockAcquired}"]
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)

**Section sources**
- [anti-clone-scan-counter.service.ts:1-139](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L1-L139)
- [scan-frequency-anomaly.service.ts:15-31](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L15-L31)

### Privacy-Preserving Scan Analytics
- Request context is sanitized and persisted with hashed identifiers to protect privacy.
- GPS coordinates are only recorded if consent header is present and values are valid.
- Device fingerprint source is either explicit or derived from IP+UA.

```mermaid
flowchart TD
RC(["sanitizeRequestContext"]) --> IP["getClientIp"]
RC --> UA["Sanitized User-Agent"]
RC --> UID["Authenticated user id (optional)"]
RC --> FP["deviceFingerprintSource<br/>explicit or IP+UA"]
RC --> GPS["getConsentedGps (optional)"]
IP --> Out["Return SanitizedRequestContext"]
UA --> Out
UID --> Out
FP --> Out
GPS --> Out
```

**Diagram sources**
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)

**Section sources**
- [scan.service.ts:8-58](file://apps/api/src/modules/scan/scan.service.ts#L8-L58)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)

### Administrative Access Control
- Global guards register Firebase Auth and Roles guards at application level.
- AdminGuard enforces OWNER or ADMIN roles for protected routes.

```mermaid
classDiagram
class AuthModule {
+FirebaseAuthGuard
+RolesGuard
+USER_RESOLVER
}
class AdminGuard {
+canActivate(context) bool
}
AuthModule --> AdminGuard : "registered as APP_GUARD"
```

**Diagram sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [admin.guard.ts:4-24](file://apps/api/src/modules/admin/admin.guard.ts#L4-L24)

**Section sources**
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)
- [admin.guard.ts:1-25](file://apps/api/src/modules/admin/admin.guard.ts#L1-L25)

### Compliance and Audit Logging
- ComplianceService aggregates QR batch, print job, QR code, and audit timelines for traceability.
- AuditLogger writes auditable events for compliance actions.

```mermaid
sequenceDiagram
participant A as "Actor"
participant CS as "ComplianceService"
participant DB as "PrismaService"
participant AL as "AuditLogger"
A->>CS : "Trace QR batch / print job / QR code"
CS->>DB : "Load related entities"
DB-->>CS : "Aggregated data"
CS->>AL : "append({action : COMPLIANCE_TRACE_VIEWED})"
AL-->>CS : "ok"
CS-->>A : "Sanitized trace report"
```

**Diagram sources**
- [compliance.service.ts:16-64](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L64)
- [compliance.service.ts:251-258](file://apps/api/src/modules/compliance/compliance.service.ts#L251-L258)

**Section sources**
- [compliance.service.ts:10-259](file://apps/api/src/modules/compliance/compliance.service.ts#L10-L259)

## Dependency Analysis
- VerifyController depends on QrCoreService, ScanService, and AntiCloneScanCounterService.
- VerifyRateLimitGuard depends on RedisRateLimitService.
- QrCoreModule wires RedisRateLimitService, VerifyRateLimitGuard, and QR core services.
- AuthModule registers global guards; AdminGuard is used by admin controllers.

```mermaid
graph LR
VC["VerifyController"] --> S["QrCoreService"]
VC --> SS["ScanService"]
VC --> ACS["AntiCloneScanCounterService"]
VRLG["VerifyRateLimitGuard"] --> RL["RedisRateLimitService"]
QRCORE["QrCoreModule"] --> VC
QRCORE --> VRLG
QRCORE --> RL
AUTH["AuthModule"] --> AG["AdminGuard"]
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [verify-rate-limit-guard.ts:7-8](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L7-L8)
- [qr-core.module.ts:19-49](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L49)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)

**Section sources**
- [verify.controller.ts:1-11](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L11)
- [verify-rate-limit-guard.ts:1-4](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L1-L4)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [auth.module.ts:1-70](file://apps/api/src/modules/auth/auth.module.ts#L1-L70)

## Performance Considerations
- Redis-based rate limiting and anti-clone counters provide O(1) operations with TTL-based cleanup.
- Local fallback avoids service disruption but is not shared across instances; tune thresholds accordingly.
- Hashing of PII during scan logging reduces storage and risk exposure.
- Asynchronous audit logging minimizes latency impact on verification.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- 429 Too Many Requests:
  - Cause: Rate limit exceeded for the client IP within the configured window.
  - Action: Increase RATE_LIMIT_MAX_REQUESTS or RATE_LIMIT_WINDOW_SECONDS; reduce client polling.
- Redis unavailability:
  - Symptoms: Anti-clone marking skipped; local fallback used for rate limiting.
  - Action: Check REDIS_URL connectivity; confirm environment variable precedence.
- Exceeded scan frequency:
  - Symptoms: QR marked as suspect; risk event recorded with dedupe key.
  - Action: Review thresholds (ANTI_CLONE_MAX_SCANS_PER_WINDOW, ANTI_CLONE_WINDOW_SECONDS); investigate traffic pattern.
- Missing or invalid GPS:
  - Cause: Consent header missing or invalid coordinates.
  - Action: Ensure x-gps-consent=true and valid numeric ranges; otherwise GPS omitted.
- Admin access denied:
  - Cause: Missing or insufficient roles (OWNER/ADMIN).
  - Action: Verify Firebase auth and role assignment.

**Section sources**
- [verify-rate-limit-guard.ts:20-25](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L20-L25)
- [redis-rate-limit.service.ts:20-34](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L20-L34)
- [anti-clone-scan-counter.service.ts:72-75](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L75)
- [anti-clone-scan-counter.service.ts:92-100](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L92-L100)
- [request-sanitizer.ts:43-60](file://apps/api/src/modules/scan/request-sanitizer.ts#L43-L60)
- [admin.guard.ts:10-22](file://apps/api/src/modules/admin/admin.guard.ts#L10-L22)

## Conclusion
The IVS Trust Platform implements a layered security model centered on server-side HMAC verification, robust rate limiting, anti-clone protections, privacy-safe analytics, and strict administrative access control. Compliance and audit logging support traceability and governance. Operational hardening relies on environment-driven configuration and graceful degradation when external systems are unavailable.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Security Baseline Policies
- Do not embed sensitive internal data in QR payloads; only public summaries are returned.
- Enforce HMAC verification with rotating keys identified by kid.
- Apply rate limiting and anti-clone rules before marking QR as suspect.
- Persist privacy-safe scan logs with hashed identifiers and optional GPS only with consent.

**Section sources**
- [qr-security-model.md:3-27](file://docs/qr-security-model.md#L3-L27)
- [qr-security-model.md:76-89](file://docs/qr-security-model.md#L76-L89)

### Credential Management and Access Control
- Firebase Auth guard and Roles guard registered globally; AdminGuard restricts OWNER/ADMIN endpoints.
- User resolver maps Firebase UIDs to platform roles and seller associations.

**Section sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [admin.guard.ts:4-24](file://apps/api/src/modules/admin/admin.guard.ts#L4-L24)

### Configuration Options
- Rate limiting:
  - RATE_LIMIT_WINDOW_SECONDS or RATE_LIMIT_VERIFY_WINDOW_SECONDS
  - RATE_LIMIT_MAX_REQUESTS or RATE_LIMIT_VERIFY_MAX_REQUESTS
- Anti-clone:
  - ANTI_CLONE_WINDOW_SECONDS
  - ANTI_CLONE_MAX_SCANS_PER_WINDOW
- Scan frequency:
  - SCAN_FREQUENCY_WINDOW_SECONDS
  - SCAN_FREQUENCY_MAX_SCANS
- Redis:
  - REDIS_URL
  - RATE_LIMIT_DISABLED (boolean to disable rate limiting)

**Section sources**
- [verify-rate-limit-guard.ts:12-19](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L12-L19)
- [anti-clone-scan-counter.service.ts:109-121](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L109-L121)
- [scan-frequency-anomaly.service.ts:24-30](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L24-L30)
- [redis-rate-limit.service.ts:10-16](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L10-L16)

### Monitoring and Observability
- Risk events are recorded with rule code, severity, and dedupe key for deduplicated alerting.
- Compliance traces capture timeline of QR lifecycle and audit logs for regulatory review.
- AuditLogger appends auditable events for compliance actions.

**Section sources**
- [verify.controller.ts:53-66](file://apps/api/src/modules/qr-core/verify.controller.ts#L53-L66)
- [scan.service.ts:42-52](file://apps/api/src/modules/scan/scan.service.ts#L42-L52)
- [compliance.service.ts:251-258](file://apps/api/src/modules/compliance/compliance.service.ts#L251-L258)

### Threat Modeling and Mitigations
- Man-in-the-middle replay attacks: Mitigated by HMAC signature verification with rotating keys.
- Abuse via high-volume verification: Mitigated by IP-based rate limiting.
- Automated cloning/scanning: Mitigated by windowed scan counters and advisory locking.
- Privacy violations: Mitigated by hashing IPs/device fingerprints and requiring consent for GPS.
- Unauthorized admin access: Mitigated by OWNER/ADMIN role checks.

**Section sources**
- [qr-security-model.md:28-59](file://docs/qr-security-model.md#L28-L59)
- [verify-rate-limit-guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit-guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)
- [admin.guard.ts:14-22](file://apps/api/src/modules/admin/admin.guard.ts#L14-L22)

### Incident Response Procedures
- Detect anomalies: Monitor risk events and scan frequency alerts.
- Contain: Temporarily adjust thresholds or disable rate limiting if necessary; review Redis connectivity.
- Investigate: Use compliance traces to reconstruct QR lifecycles and scan logs.
- Report: Ensure audit logs capture all actions taken.

**Section sources**
- [verify.controller.ts:78-80](file://apps/api/src/modules/qr-core/verify.controller.ts#L78-L80)
- [compliance.service.ts:16-64](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L64)