# Public Verification API

<cite>
**Referenced Files in This Document**
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [hmac.ts](file://packages/qr-core/src/hmac.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [request-sanitizer.ts](file://apps/api/src/modules/scan/request-sanitizer.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
- [public-verify.e2e-spec.ts](file://apps/api/test/public-verify.e2e-spec.ts)
- [api-contract.md](file://docs/api-contract.md)
- [qr-security-model.md](file://docs/qr-security-model.md)
- [index.ts (shared-types)](file://packages/shared-types/src/index.ts)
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
This document specifies the public QR verification API endpoint GET /v1/verify/:publicCode. It covers URL parameters, request validation, HMAC signature verification, response formats, verification flow, status codes, error handling, security considerations, anti-clone protection, privacy-preserving logging, and client integration best practices.

## Project Structure
The public verification endpoint is implemented in the API application under the QR core module. Supporting components include rate limiting, anti-clone scanning, request sanitization, and scan logging.

```mermaid
graph TB
Client["Client"] --> Ctrl["VerifyController<br/>GET /v1/verify/:publicCode"]
Ctrl --> Guard["VerifyRateLimitGuard"]
Ctrl --> Service["QrCoreService"]
Service --> HMAC["HMAC Utilities"]
Service --> Repo["QR Repository"]
Ctrl --> AntiClone["AntiCloneScanCounterService"]
Ctrl --> ScanSvc["ScanService"]
ScanSvc --> ScanRepo["ScanLogRepository"]
```

**Diagram sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [verify-rate-limit.guard.ts:7-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L7-L28)
- [qr-core.service.ts:259-343](file://packages/qr-core/src/qr-core.service.ts#L259-L343)
- [hmac.ts:113-153](file://packages/qr-core/src/hmac.ts#L113-L153)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.repository.ts:101-145](file://apps/api/src/modules/scan/scan.repository.ts#L101-L145)

**Section sources**
- [verify.controller.ts:13-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L84)
- [api-contract.md:5](file://docs/api-contract.md#L5)

## Core Components
- VerifyController: Exposes GET /v1/verify/:publicCode, applies rate limiting, orchestrates verification, anti-clone checks, and scan logging.
- QrCoreService: Performs signature verification, status evaluation, and constructs public responses.
- HMAC utilities: Encode/decode tokens, compute and verify signatures, and manage key providers.
- Rate limiting: Redis-backed consumption with local fallback.
- Anti-clone scanning: Atomic counters and deduplication lock for scan-frequency anomaly detection.
- Scan logging: Privacy-preserving logging with hashed identifiers and sanitized request context.

**Section sources**
- [verify.controller.ts:15-84](file://apps/api/src/modules/qr-core/verify.controller.ts#L15-L84)
- [qr-core.service.ts:259-424](file://packages/qr-core/src/qr-core.service.ts#L259-L424)
- [hmac.ts:90-153](file://packages/qr-core/src/hmac.ts#L90-L153)
- [verify-rate-limit.guard.ts:7-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L7-L28)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)

## Architecture Overview
The verification pipeline validates the request, enforces rate limits, verifies the QR signature, evaluates lifecycle status, optionally triggers anti-clone logic, records scan logs, and returns a public-safe response.

```mermaid
sequenceDiagram
participant C as "Client"
participant VC as "VerifyController"
participant RL as "VerifyRateLimitGuard"
participant RS as "RedisRateLimitService"
participant S as "QrCoreService"
participant AC as "AntiCloneScanCounterService"
participant SS as "ScanService"
participant SR as "ScanLogRepository"
C->>VC : GET /v1/verify/ : publicCode
VC->>RL : canActivate()
RL->>RS : consume("rate-limit : verify : {ip}", limit, window)
RS-->>RL : allowed?
RL-->>VC : allowed or throws TOO_MANY_REQUESTS
VC->>S : verifyQrCodeDetailed(publicCode)
S-->>VC : {response, qrStatus, qrCodeId, ...}
alt eligible for frequency check
VC->>AC : recordScan({publicCode, qrCodeId})
AC-->>VC : {exceeded, lockAcquired, ...}
opt lock acquired
VC->>S : markSuspect(publicCode, reason)
S-->>VC : updated QR
VC->>SS : recordRiskEvent(scanLogId, ruleCode, severity, metadata)
end
end
VC->>SS : recordVerifyScan({request, result, qrCodeId, publicCode, qrStatus})
SS->>SR : append(...)
VC-->>C : PublicVerifyResponse
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-27](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L27)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)

## Detailed Component Analysis

### Endpoint Definition
- Method: GET
- Path: /v1/verify/:publicCode
- URL Parameter:
  - publicCode: Non-empty string representing the public QR identifier.

Validation and guards:
- Public decorator indicates the route is publicly accessible.
- VerifyRateLimitGuard enforces per-IP rate limits using Redis with a local fallback.

Response:
- Returns PublicVerifyResponse with result and optional summaries and messaging.

Status codes:
- 200 OK: Successful verification; response body contains the verification result.
- 429 Too Many Requests: Returned by VerifyRateLimitGuard when exceeding configured limits.

Security:
- Signature verification is performed server-side using stored fields and keys.
- Public response excludes sensitive fields such as signature, productHash, qrToken, and HMAC kid.

**Section sources**
- [verify.controller.ts:13-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L24)
- [verify-rate-limit.guard.ts:10-27](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L27)
- [api-contract.md:5](file://docs/api-contract.md#L5)
- [api-contract.md:37](file://docs/api-contract.md#L37-L45)

### HMAC Signature Verification
The verification process reconstructs the payload from server-side QR fields and validates the stored signature against the active key provider.

Key steps:
- Load QR by publicCode.
- Reconstruct payload from stored fields (version, kid, publicCode, productHash, issuedAt).
- Verify signature using HMAC-SHA256 with the key provider.
- Compare signed productHash with stored productHash.
- Apply lifecycle rules and return appropriate PublicVerifyResponse.

Environment configuration:
- QR_HMAC_KEYS: JSON object of kid to secret.
- QR_HMAC_ACTIVE_KID: Active key identifier.
- QR_HMAC_ALGORITHM: Algorithm selector (currently enforced to HMAC-SHA256).

```mermaid
flowchart TD
Start(["Start"]) --> LoadQR["Load QR by publicCode"]
LoadQR --> Found{"QR found?"}
Found --> |No| InvalidResp["Return INVALID response"]
Found --> |Yes| Reconstruct["Reconstruct payload from stored fields"]
Reconstruct --> VerifySig["Verify signature with HMAC-SHA256"]
VerifySig --> SigValid{"Signature valid AND productHash matches?"}
SigValid --> |No| InvalidResp
SigValid --> |Yes| CheckExpiry["Check expiration"]
CheckExpiry --> Expired{"Expired and not VOIDED/EXPIRED?"}
Expired --> |Yes| MarkExpire["Transition to EXPIRED"] --> ExpiredResp["Return EXPIRED response"]
Expired --> |No| StatusEval["Evaluate status and return public response"]
StatusEval --> End(["End"])
```

**Diagram sources**
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [hmac.ts:123-153](file://packages/qr-core/src/hmac.ts#L123-L153)

**Section sources**
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [hmac.ts:113-153](file://packages/qr-core/src/hmac.ts#L113-L153)
- [qr-security-model.md:28](file://docs/qr-security-model.md#L28-L36)

### Anti-Clone Protection and Scan Frequency
Eligibility:
- Frequency checks apply only when QR status is ACTIVATED or GENUINE.

Mechanism:
- Atomic increment of a Redis counter keyed by publicCode and window start.
- Deduplication lock via SET NX EX keyed by qrCodeId and window start.
- If exceeded and lock acquired, mark QR as SUSPECT and record a single risk event with dedupe key.

Behavior:
- Automatic voiding is not performed; only marking as SUSPECT occurs.
- If Redis is unavailable, verification proceeds without automatic suspect marking.

```mermaid
flowchart TD
StartAC(["Start Anti-Clone Check"]) --> Eligible{"Status ACTIVATED or GENUINE?"}
Eligible --> |No| SkipAC["Skip frequency check"]
Eligible --> |Yes| Incr["INCR counter: qrscan:{publicCode}:{windowStart}"]
Incr --> CountExceeded{"count > maxScans?"}
CountExceeded --> |No| Continue["Continue normal verification"]
CountExceeded --> |Yes| Lock["SET NX lock: qrscan:suspect-lock:{qrCodeId}:{windowStart}"]
Lock --> Acquired{"Lock acquired?"}
Acquired --> |No| Continue
Acquired --> |Yes| MarkSuspect["Mark QR SUSPECT"] --> RiskEvent["Record risk event with dedupe key"] --> Continue
```

**Diagram sources**
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [qr-security-model.md:63](file://docs/qr-security-model.md#L63-L74)

**Section sources**
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [qr-security-model.md:63](file://docs/qr-security-model.md#L63-L74)

### Privacy-Preserving Verification Logging
Logging fields:
- Timestamp, IP hash, device fingerprint hash, user agent, scan result, QR status at scan time.
- Optional GPS coordinates when consent headers are provided.
- Optional authenticated user ID from server-side auth context.

Sanitization:
- Request context is sanitized and hashed before persistence.
- Raw IP and device fingerprint are not stored; only hashed values are persisted.

```mermaid
classDiagram
class ScanService {
+recordVerifyScan(input) ScanLogRecord
+countRecentScans(publicCode, windowSeconds, now) number
+recordRiskEvent(input) ScanRiskEventRecord
}
class ScanLogRepository {
<<interface>>
+append(input) ScanLogRecord
+countRecentByPublicCode(input) number
+appendRiskEvent(input) ScanRiskEventRecord
}
class PrismaScanLogRepository {
+append(input) ScanLogRecord
+countRecentByPublicCode(input) number
+appendRiskEvent(input) ScanRiskEventRecord
}
class InMemoryScanLogRepository {
+append(input) ScanLogRecord
+countRecentByPublicCode(input) number
+appendRiskEvent(input) ScanRiskEventRecord
}
class RequestSanitizer {
+sanitizeRequestContext(request) SanitizedRequestContext
+getClientIp(request) string
}
ScanService --> ScanLogRepository : "uses"
ScanLogRepository <|.. PrismaScanLogRepository
ScanLogRepository <|.. InMemoryScanLogRepository
ScanService --> RequestSanitizer : "sanitizes context"
```

**Diagram sources**
- [scan.service.ts:9-52](file://apps/api/src/modules/scan/scan.service.ts#L9-L52)
- [scan.repository.ts:47-99](file://apps/api/src/modules/scan/scan.repository.ts#L47-L99)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)
- [request-sanitizer.ts:14-26](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L26)

**Section sources**
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [request-sanitizer.ts:14-65](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L65)
- [api-contract.md:47](file://docs/api-contract.md#L47-L61)

### Response Formats and Status Codes
PublicVerifyResponse fields:
- result: One of GENUINE, SUSPECT, INVALID, VOIDED, EXPIRED.
- productSummary: Public product fields (name, brand, skuCode, batchCode, publicRef).
- sellerSummary: Public seller fields (displayName, verified, publicRef).
- warningMessage: Human-readable warning or null.
- supportAction: Human-readable action hint or null.

Status codes:
- 200 OK: Normal response with verification result.
- 429 Too Many Requests: Rate limit exceeded.

Examples (from tests):
- GENUINE response for an activated QR with product and seller summaries.
- INVALID response for unknown public code with warning and support action.
- VOIDED response for voided QR.
- EXPIRED response for expired QR.
- SUSPECT response after exceeding scan frequency threshold with deduped risk event.

**Section sources**
- [index.ts (shared-types):175-181](file://packages/shared-types/src/index.ts#L175-L181)
- [qr-core.service.ts:384-424](file://packages/qr-core/src/qr-core.service.ts#L384-L424)
- [public-verify.e2e-spec.ts:49-88](file://apps/api/test/public-verify.e2e-spec.ts#L49-L88)
- [public-verify.e2e-spec.ts:120-138](file://apps/api/test/public-verify.e2e-spec.ts#L120-L138)

### Rate Limiting
Configuration:
- Window seconds and max requests configurable via environment variables with fallback defaults.
- Per-IP sliding window enforcement using Redis with local in-memory fallback.

Behavior:
- On Redis failure, consumption falls back to local counters.
- On success, TTL is set for the key equal to the window duration.

**Section sources**
- [verify-rate-limit.guard.ts:10-27](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L27)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)

### Security Considerations
- Public endpoint trusts only server-side QR state; client-provided data is ignored.
- HMAC verification uses stored kid and signature; QR payload does not include sensitive fields.
- Public response excludes internal identifiers, signatures, and secrets.
- Anti-clone logic uses atomic Redis operations and deduplication to prevent race conditions.
- Privacy logging stores hashes instead of raw identifiers.

**Section sources**
- [qr-security-model.md:50](file://docs/qr-security-model.md#L50-L62)
- [qr-security-model.md:78-88](file://docs/qr-security-model.md#L78-L88)
- [api-contract.md:47](file://docs/api-contract.md#L47-L61)

## Dependency Analysis
The VerifyController depends on QrCoreService for verification, AntiCloneScanCounterService for anomaly detection, and ScanService for logging. Rate limiting is handled by VerifyRateLimitGuard backed by RedisRateLimitService.

```mermaid
graph LR
VC["VerifyController"] --> VRLG["VerifyRateLimitGuard"]
VC --> QCS["QrCoreService"]
VC --> ACSCS["AntiCloneScanCounterService"]
VC --> SS["ScanService"]
SS --> SLR["ScanLogRepository"]
VRLG --> RRLS["RedisRateLimitService"]
QCS --> HMACU["HMAC Utilities"]
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [verify-rate-limit.guard.ts:8](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L8)
- [redis-rate-limit.service.ts:5](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5)
- [qr-core.service.ts:50](file://packages/qr-core/src/qr-core.service.ts#L50)
- [hmac.ts:90](file://packages/qr-core/src/hmac.ts#L90)
- [anti-clone-scan-counter.service.ts:28](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L28)
- [scan.service.ts:9](file://apps/api/src/modules/scan/scan.service.ts#L9)
- [scan.repository.ts:47](file://apps/api/src/modules/scan/scan.repository.ts#L47)

**Section sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [qr-core.service.ts:50](file://packages/qr-core/src/qr-core.service.ts#L50)
- [hmac.ts:90](file://packages/qr-core/src/hmac.ts#L90)
- [verify-rate-limit.guard.ts:8](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L8)
- [redis-rate-limit.service.ts:5](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5)
- [anti-clone-scan-counter.service.ts:28](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L28)
- [scan.service.ts:9](file://apps/api/src/modules/scan/scan.service.ts#L9)
- [scan.repository.ts:47](file://apps/api/src/modules/scan/scan.repository.ts#L47)

## Performance Considerations
- Redis-backed rate limiting and anti-clone counters provide linear-time operations with constant-time complexity per request.
- Local fallback ensures resilience when Redis is unavailable.
- Hashing of IP and device fingerprints reduces storage overhead and protects privacy.
- Deduplication of risk events prevents redundant database writes.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common scenarios and resolutions:
- Rate limit exceeded (429): Reduce request frequency or increase limits via environment variables.
- INVALID response: Indicates unknown public code, invalid signature, or mismatched product hash.
- SUSPECT response: QR exceeded scan frequency threshold; verify manually and retain purchase evidence.
- EXPIRED response: QR has expired; contact seller or support for replacement verification.
- VOIDED response: QR has been voided; contact support if recently purchased.

Operational checks:
- Confirm HMAC key configuration (active kid and key map).
- Verify Redis connectivity for anti-clone and rate limiting features.
- Review scan logs and risk events for anomalies.

**Section sources**
- [verify-rate-limit.guard.ts:23-25](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L23-L25)
- [qr-core.service.ts:266-282](file://packages/qr-core/src/qr-core.service.ts#L266-L282)
- [qr-core.service.ts:307-325](file://packages/qr-core/src/qr-core.service.ts#L307-L325)
- [qr-core.service.ts:318-335](file://packages/qr-core/src/qr-core.service.ts#L318-L335)
- [qr-core.service.ts:338-342](file://packages/qr-core/src/qr-core.service.ts#L338-L342)
- [public-verify.e2e-spec.ts:71-88](file://apps/api/test/public-verify.e2e-spec.ts#L71-L88)
- [public-verify.e2e-spec.ts:120-138](file://apps/api/test/public-verify.e2e-spec.ts#L120-L138)

## Conclusion
The GET /v1/verify/:publicCode endpoint provides a secure, privacy-preserving, and rate-limited verification mechanism. It leverages server-side HMAC verification, lifecycle-aware responses, anti-clone protections, and privacy-safe logging to deliver reliable and auditable QR verification for clients.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### API Reference
- Endpoint: GET /v1/verify/:publicCode
- URL Parameters:
  - publicCode: string (required)
- Headers:
  - x-device-fingerprint: optional device fingerprint
  - x-gps-consent: "true" to include GPS
  - x-gps-latitude/x-gps-longitude: numeric WGS84 coordinates when consented
  - x-admin-role: "admin" for admin endpoints (development placeholder)
- Environment Variables:
  - RATE_LIMIT_WINDOW_SECONDS / RATE_LIMIT_VERIFY_WINDOW_SECONDS
  - RATE_LIMIT_MAX_REQUESTS / RATE_LIMIT_VERIFY_MAX_REQUESTS
  - REDIS_URL
  - QR_HMAC_KEYS (JSON object)
  - QR_HMAC_ACTIVE_KID
  - QR_HMAC_ALGORITHM
  - ANTI_CLONE_WINDOW_SECONDS
  - ANTI_CLONE_MAX_SCANS_PER_WINDOW

**Section sources**
- [api-contract.md:5](file://docs/api-contract.md#L5)
- [verify-rate-limit.guard.ts:12-19](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L12-L19)
- [redis-rate-limit.service.ts:10-17](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L10-L17)
- [hmac.ts:58-88](file://packages/qr-core/src/hmac.ts#L58-L88)
- [anti-clone-scan-counter.service.ts:109-121](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L109-L121)

### Client Integration Best Practices
- Always handle 200 responses with result field to determine next steps.
- Treat INVALID, SUSPECT, VOIDED, and EXPIRED as terminal states requiring user guidance.
- Implement exponential backoff on 429 responses.
- Respect privacy by avoiding sending sensitive identifiers in headers.
- Use x-device-fingerprint and GPS consent headers only when appropriate.

**Section sources**
- [api-contract.md:37](file://docs/api-contract.md#L37-L45)
- [api-contract.md:47](file://docs/api-contract.md#L47-L61)
- [qr-security-model.md:76](file://docs/qr-security-model.md#L76)