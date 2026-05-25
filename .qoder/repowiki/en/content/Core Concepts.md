# Core Concepts

<cite>
**Referenced Files in This Document**
- [qr-security-model.md](file://docs/qr-security-model.md)
- [hmac.ts](file://packages/qr-core/src/hmac.ts)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [prisma-qr.repository.ts](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [prisma-audit.logger.ts](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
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
This document explains the core concepts underpinning the QR verification system: cryptographic signing and verification using HMAC, QR lifecycle management, anti-clone protection, and the security baseline. It also covers the append-only audit logging system, privacy-preserving scan analytics, and risk event detection. Practical examples illustrate QR token creation and verification workflows, along with security implementation patterns and best practices for building robust authenticity verification systems.

## Project Structure
The QR verification system spans two primary areas:
- QR core domain logic and cryptography in the qr-core package
- API surface and integrations in the NestJS API application module

Key elements:
- HMAC signing and verification utilities
- QR lifecycle orchestration and status transitions
- Rate limiting and anti-clone scanning
- Privacy-preserving scan logging and risk events
- Audit logging for append-only compliance

```mermaid
graph TB
subgraph "API Module"
VC["VerifyController"]
RL["RedisRateLimitService"]
ACS["AntiCloneScanCounterService"]
SS["ScanService"]
SLRepo["PrismaScanLogRepository"]
AL["PrismaAuditLogger"]
AR["AuditLogRepository"]
end
subgraph "QR Core Package"
QCS["QrCoreService"]
HMAC["HMAC Utilities"]
REPO["PrismaQrRepository"]
TOK["qr-core.tokens"]
end
VC --> QCS
VC --> RL
VC --> ACS
VC --> SS
SS --> SLRepo
QCS --> REPO
QCS --> HMAC
QCS --> AL
AL --> AR
TOK --> QCS
```

**Diagram sources**
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [redis-rate-limit.service.ts:1-57](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L1-L57)
- [anti-clone-scan-counter.service.ts:1-139](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L1-L139)
- [scan.service.ts:1-58](file://apps/api/src/modules/scan/scan.service.ts#L1-L58)
- [scan.repository.ts:1-220](file://apps/api/src/modules/scan/scan.repository.ts#L1-L220)
- [prisma-audit.logger.ts:1-13](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L1-L13)
- [audit-log.repository.ts:1-83](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L1-L83)
- [qr-core.service.ts:1-518](file://packages/qr-core/src/qr-core.service.ts#L1-L518)
- [hmac.ts:1-211](file://packages/qr-core/src/hmac.ts#L1-L211)
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

**Section sources**
- [qr-security-model.md:1-101](file://docs/qr-security-model.md#L1-L101)
- [qr-core.service.ts:1-518](file://packages/qr-core/src/qr-core.service.ts#L1-L518)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)

## Core Components
- HMAC signing and verification: Deterministic tokenization with versioned payload and HMAC-SHA256 signatures, supporting key rotation via kid.
- QR lifecycle management: Status transitions (CREATED, ACTIVATED, GENUINE, SUSPECT, LOCKED, RECALLED, VOIDED, EXPIRED) with audit trails and state validation.
- Anti-clone protection: Windowed scan counters with Redis-backed atomic increments and advisory locks to mark suspect QRs.
- Privacy-preserving scan analytics: IP and device fingerprint hashed before persistence; optional GPS consent fields.
- Append-only audit logging: Immutable audit log entries for all state changes and QR actions.

**Section sources**
- [qr-security-model.md:28-101](file://docs/qr-security-model.md#L28-L101)
- [hmac.ts:14-36](file://packages/qr-core/src/hmac.ts#L14-L36)
- [qr-core.service.ts:49-462](file://packages/qr-core/src/qr-core.service.ts#L49-L462)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)

## Architecture Overview
The verification flow enforces a strict server-side validation model: the public endpoint accepts only the publicCode, reconstructs the canonical payload from server-side state, verifies the HMAC signature, compares the product hash, applies lifecycle rules, and returns a sanitized public response. Anti-clone checks and scan logging occur alongside verification, with risk events recorded for anomaly detection.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Controller as "VerifyController"
participant Service as "QrCoreService"
participant Repo as "PrismaQrRepository"
participant Key as "HmacKeyProvider"
participant Anti as "AntiCloneScanCounterService"
participant Scan as "ScanService"
participant Log as "PrismaScanLogRepository"
participant Audit as "PrismaAuditLogger"
Client->>Controller : GET /v1/verify/ : publicCode
Controller->>Controller : Apply rate limit
Controller->>Service : verifyQrCodeDetailed(publicCode)
Service->>Repo : findByPublicCode(publicCode)
Repo-->>Service : QrCodeRecord
Service->>Key : verify signature with kid
Key-->>Service : verification result
Service->>Service : compare productHash
alt Signature invalid or hashes mismatch
Service-->>Controller : INVALID response
else Signature valid
Service->>Service : apply lifecycle rules
Service-->>Controller : PublicVerifyResponse
end
Controller->>Anti : recordScan(publicCode, qrCodeId)
Anti-->>Controller : exceeded/lockAcquired
opt Suspect threshold reached
Controller->>Service : markSuspect(...)
Service->>Audit : append QR_STATUS_CHANGED
end
Controller->>Scan : recordVerifyScan(...)
Scan->>Log : append(scan log)
opt Risk event detected
Controller->>Scan : recordRiskEvent(...)
Scan->>Log : appendRiskEvent(dedupeKey)
end
Controller-->>Client : PublicVerifyResponse
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [prisma-qr.repository.ts:102-105](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L102-L105)
- [hmac.ts:113-153](file://packages/qr-core/src/hmac.ts#L113-L153)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:12-33](file://apps/api/src/modules/scan/scan.service.ts#L12-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)

## Detailed Component Analysis

### Cryptographic Signing and Verification (HMAC)
- Token format: ivs1.<base64url canonical payload>.<base64url HMAC signature>
- Payload version 1 fields: version, kid, publicCode, productHash, issuedAt
- Algorithm: HMAC-SHA256
- Key management: Environment-based provider supports key rotation via kid; active kid must be present and its secret must be defined
- Verification: Canonical JSON serialization, signature recomputation, and constant-time comparison

```mermaid
flowchart TD
Start(["Start"]) --> Build["Build payload from QR record"]
Build --> Sign["Compute HMAC signature"]
Sign --> Encode["Encode token as ivs1.<payload>.<signature>"]
Encode --> Return(["Return signed token"])
```

**Diagram sources**
- [hmac.ts:90-111](file://packages/qr-core/src/hmac.ts#L90-L111)
- [qr-core.service.ts:182-190](file://packages/qr-core/src/qr-core.service.ts#L182-L190)

**Section sources**
- [qr-security-model.md:10-36](file://docs/qr-security-model.md#L10-L36)
- [hmac.ts:14-36](file://packages/qr-core/src/hmac.ts#L14-L36)
- [qr-core.service.ts:178-225](file://packages/qr-core/src/qr-core.service.ts#L178-L225)

### QR Lifecycle Management
- Creation: Generates productHash deterministically from product metadata; signs payload; persists QR record with status CREATED
- Activation: Transitions to ACTIVATED and later to GENUINE upon successful verification
- Status transitions: Enforced by lifecycle assertions; updates status logs and audit logs
- Expiration: Checks expiry and transitions to EXPIRED if applicable
- Public response sanitization: Returns only public fields per policy

```mermaid
stateDiagram-v2
[*] --> CREATED
CREATED --> ACTIVATED : "markActivated()"
ACTIVATED --> GENUINE : "verify -> valid"
ACTIVATED --> EXPIRED : "verify -> expired"
GENUINE --> SUSPECT : "markSuspect()"
CREATED --> VOIDED : "void()"
ACTIVATED --> LOCKED : "lock()"
SUSPECT --> [*]
LOCKED --> [*]
VOIDED --> [*]
EXPIRED --> [*]
```

**Diagram sources**
- [qr-core.service.ts:345-382](file://packages/qr-core/src/qr-core.service.ts#L345-L382)
- [qr-core.service.ts:298-343](file://packages/qr-core/src/qr-core.service.ts#L298-L343)

**Section sources**
- [qr-security-model.md:50-62](file://docs/qr-security-model.md#L50-L62)
- [qr-core.service.ts:49-462](file://packages/qr-core/src/qr-core.service.ts#L49-L462)

### Anti-Clone Protection Strategies
- Windowed scan counting: Atomic INCR of Redis key per publicCode per time window
- Threshold gating: Advisory lock acquisition to safely mark QR as SUSPECT
- Deduplication: Risk events use dedupeKey scoped to windowStart to avoid duplicates
- Graceful degradation: If Redis unavailable, continue verification and skip automatic suspect marking

```mermaid
flowchart TD
Enter(["recordScan"]) --> Calc["Compute windowStart, keys"]
Calc --> Incr["INCR counter key"]
Incr --> First{"First increment?"}
First --> |Yes| Expire["Set TTL on counter"]
First --> |No| Check["Compare to max scans"]
Expire --> Check
Check --> Under{"Under threshold?"}
Under --> |Yes| Ok["Return available"]
Under --> |No| Lock["SET NX lock key"]
Lock --> Return(["Return exceeded + lockAcquired"])
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)

**Section sources**
- [qr-security-model.md:63-76](file://docs/qr-security-model.md#L63-L76)
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)
- [scan-frequency-anomaly.service.ts:17-22](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L17-L22)

### Security Baseline and Data Handling
- Read-only HMAC secrets: Secrets are loaded from environment and never stored in the database
- Versioned public data payloads: Only canonicalized payload fields are signed; publicCode and productHash are exposed to clients
- Server-side state validation: Public verify ignores client-provided signature; reconstructs payload from server-side fields and verifies against stored kid/signature
- Public response safety: Only permitted fields returned; no internal IDs, raw audit data, or secrets
- Print export safety: Admin exports exclude qrToken, signature, hmacKid, productHash, and HMAC secrets

**Section sources**
- [qr-security-model.md:28-101](file://docs/qr-security-model.md#L28-L101)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [prisma-qr.repository.ts:72-100](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L72-L100)

### Append-Only Audit Logging System
- Audit logger appends immutable entries for QR and batch actions
- Repositories persist audit entries and support lookup by entity or actor
- QR status transitions trigger audit entries with before/after snapshots

```mermaid
classDiagram
class PrismaAuditLogger {
+append(input) AuditLogEntry
}
class AuditLogRepository {
+create(input) AuditLogEntry
+findMany() AuditLogEntry[]
+findByEntity(entityType, entityId) AuditLogEntry[]
+findByActor(actorId) AuditLogEntry[]
+findById(id) AuditLogEntry?
}
PrismaAuditLogger --> AuditLogRepository : "uses"
```

**Diagram sources**
- [prisma-audit.logger.ts:6-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L6-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

**Section sources**
- [qr-core.service.ts:65-72](file://packages/qr-core/src/qr-core.service.ts#L65-L72)
- [qr-core.service.ts:108-115](file://packages/qr-core/src/qr-core.service.ts#L108-L115)
- [qr-core.service.ts:371-381](file://packages/qr-core/src/qr-core.service.ts#L371-L381)
- [audit-log.repository.ts:25-51](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L25-L51)

### Privacy-Preserving Scan Analytics and Risk Events
- Scan logs store hashed IP and device fingerprint; optional GPS coordinates with consent
- Risk events are deduplicated by dedupeKey and associated with scan logs
- Scan service exposes recent scan counts and risk event recording

```mermaid
sequenceDiagram
participant Controller as "VerifyController"
participant Scan as "ScanService"
participant Repo as "PrismaScanLogRepository"
Controller->>Scan : recordVerifyScan(...)
Scan->>Repo : append(scan log)
Repo-->>Scan : ScanLogRecord
Controller->>Scan : recordRiskEvent(...)
Scan->>Repo : appendRiskEvent(dedupeKey)
Repo-->>Scan : ScanRiskEventRecord
```

**Diagram sources**
- [verify.controller.ts:70-82](file://apps/api/src/modules/qr-core/verify.controller.ts#L70-L82)
- [scan.service.ts:12-52](file://apps/api/src/modules/scan/scan.service.ts#L12-L52)
- [scan.repository.ts:104-186](file://apps/api/src/modules/scan/scan.repository.ts#L104-L186)

**Section sources**
- [qr-security-model.md:76-88](file://docs/qr-security-model.md#L76-L88)
- [scan.service.ts:12-52](file://apps/api/src/modules/scan/scan.service.ts#L12-L52)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)

### Practical Examples

#### QR Token Creation Workflow
- Inputs: Product metadata (productId, skuId, batchId, serialNo, sellerId, createdTimestamp), optional publicCode, summaries, expiration
- Steps:
  - Compute productHash deterministically
  - Sign payload with HMAC key provider
  - Persist QR record with signature, kid, payload version, status CREATED
  - Append status log and audit entry

**Section sources**
- [qr-core.service.ts:178-225](file://packages/qr-core/src/qr-core.service.ts#L178-L225)
- [hmac.ts:90-111](file://packages/qr-core/src/hmac.ts#L90-L111)
- [prisma-qr.repository.ts:72-100](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L72-L100)

#### Public Verification Workflow
- Inputs: publicCode
- Steps:
  - Lookup QR record by publicCode
  - Reconstruct payload from server-side fields
  - Verify HMAC signature and compare productHash
  - Apply lifecycle rules and return sanitized PublicVerifyResponse
  - Record scan log and evaluate anti-clone thresholds

**Section sources**
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)

#### Security Implementation Patterns
- Never trust client-provided signature; always reconstruct and verify server-side
- Use kid for key rotation without re-signing historical tokens
- Enforce rate limits before verification to mitigate abuse
- Persist only hashed identifiers for privacy

**Section sources**
- [qr-security-model.md:50-62](file://docs/qr-security-model.md#L50-L62)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [scan.service.ts:55-57](file://apps/api/src/modules/scan/scan.service.ts#L55-L57)

## Dependency Analysis
The QR verification system exhibits clear separation of concerns:
- API module depends on qr-core service for business logic
- qr-core service depends on repository, HMAC utilities, and audit logger
- Anti-clone and scan services integrate with Redis and scan repositories
- Tokens module defines injection tokens for DI

```mermaid
graph LR
VerifyController["VerifyController"] --> QrCoreService["QrCoreService"]
QrCoreService --> PrismaQrRepository["PrismaQrRepository"]
QrCoreService --> Hmac["HMAC Utilities"]
QrCoreService --> PrismaAuditLogger["PrismaAuditLogger"]
VerifyController --> AntiClone["AntiCloneScanCounterService"]
VerifyController --> ScanService["ScanService"]
ScanService --> PrismaScanLogRepository["PrismaScanLogRepository"]
QrCoreTokens["qr-core.tokens"] --> QrCoreService
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [qr-core.service.ts:50-55](file://packages/qr-core/src/qr-core.service.ts#L50-L55)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

**Section sources**
- [qr-core.service.ts:1-518](file://packages/qr-core/src/qr-core.service.ts#L1-L518)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)

## Performance Considerations
- Prefer server-side reconstruction of payloads to avoid redundant client data and reduce parsing overhead
- Use Redis for atomic counters and short TTLs to minimize memory footprint
- Keep public responses minimal to reduce network and serialization costs
- Batch QR operations (e.g., batch activation) to reduce repeated transitions and audits

## Troubleshooting Guide
Common issues and resolutions:
- Signature verification fails: Confirm kid matches stored kid, verify HMAC secret availability, and ensure payload version compatibility
- Redis unavailable for anti-clone: Expect graceful degradation; verification continues but automatic suspect marking is skipped
- Excessive scan frequency: Review window and max scans configuration; check dedupeKey collisions
- Missing audit entries: Verify audit logger wiring and repository connectivity

**Section sources**
- [hmac.ts:113-153](file://packages/qr-core/src/hmac.ts#L113-L153)
- [anti-clone-scan-counter.service.ts:72-75](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L75)
- [scan.repository.ts:173-185](file://apps/api/src/modules/scan/scan.repository.ts#L173-L185)

## Conclusion
The QR verification system establishes a strong security baseline by relying on server-side state validation, HMAC-based integrity, and privacy-preserving analytics. Its modular architecture enables maintainable lifecycle management, robust anti-clone controls, and auditable operations—essential for scalable authenticity verification platforms.