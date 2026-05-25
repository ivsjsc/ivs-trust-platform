# Privacy and Data Protection

<cite>
**Referenced Files in This Document**
- [request-sanitizer.ts](file://apps/api/src/modules/scan/request-sanitizer.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [prisma-audit.logger.ts](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts)
- [audit-log.repository.ts](file://apps/api/src/modules/audit-log/audit-log.repository.ts)
- [compliance.service.ts](file://apps/api/src/modules/compliance/compliance.service.ts)
- [moderation.service.ts](file://apps/api/src/modules/moderation/moderation.service.ts)
- [schema.prisma](file://prisma/schema.prisma)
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
This document explains the platform’s privacy preservation and data protection mechanisms. It covers request sanitization, anonymization of personally identifiable information (PII), privacy-preserving scan logging, hashed IP address storage, device fingerprint handling, minimal data collection, audit logging with append-only semantics, data retention considerations, compliance and moderation workflows, and public response safety to avoid sensitive information exposure. It also outlines data governance and regulatory compliance considerations aligned with the implemented controls.

## Project Structure
Privacy and data protection features are implemented across several modules:
- Request sanitization and scan logging pipeline in the scan module
- Rate limiting and anomaly detection for anti-clone scanning
- Audit logging via an audit logger and repository
- Compliance tracing and moderation workflows
- Database schema enforcing privacy-friendly indexing and constraints

```mermaid
graph TB
subgraph "API Layer"
VC["VerifyController<br/>GET /v1/verify/:publicCode"]
RL["VerifyRateLimitGuard"]
AS["AntiCloneScanCounterService"]
SF["ScanFrequencyAnomalyService"]
SS["ScanService"]
RS["RequestSanitizer"]
end
subgraph "Persistence"
PR["PrismaScanLogRepository"]
AR["PrismaAuditLogRepository"]
end
subgraph "Audit"
AL["PrismaAuditLogger"]
end
VC --> RL
VC --> AS
VC --> SS
SS --> RS
SS --> PR
VC --> AL
AL --> AR
```

**Diagram sources**
- [verify.controller.ts:13-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L89)
- [verify-rate-limit.guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L1-L35)
- [anti-clone-scan-counter.service.ts:27-128](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L27-L128)
- [scan-frequency-anomaly.service.ts:15-31](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L15-L31)
- [scan.service.ts:8-57](file://apps/api/src/modules/scan/scan.service.ts#L8-L57)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)
- [prisma-audit.logger.ts:5-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L5-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

**Section sources**
- [verify.controller.ts:13-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L89)
- [verify-rate-limit.guard.ts:1-35](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L1-L35)
- [anti-clone-scan-counter.service.ts:27-128](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L27-L128)
- [scan-frequency-anomaly.service.ts:15-31](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L15-L31)
- [scan.service.ts:8-57](file://apps/api/src/modules/scan/scan.service.ts#L8-L57)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)
- [prisma-audit.logger.ts:5-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L5-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

## Core Components
- Request sanitization and minimal PII capture:
  - Extracts client IP, user agent, optional device fingerprint header, and optional consented GPS coordinates.
  - Enforces safe header trimming and length limits.
- Privacy-preserving scan logging:
  - Stores hashed IP and device fingerprint hash instead of raw values.
  - Records only necessary metadata for risk and audit purposes.
- Anti-clone scanning and anomaly detection:
  - Uses Redis counters per public code/window to detect excessive scans.
  - Optionally marks QR codes as suspect and records risk events.
- Audit logging:
  - Append-only audit log entries with actor, action, entity, and metadata.
  - Compliance service writes trace audit entries for regulatory oversight.
- Moderation and compliance:
  - Moderation decisions and traceability are audited.
  - Compliance service aggregates timelines and summaries for oversight.

**Section sources**
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan-frequency-anomaly.service.ts:17-22](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L17-L22)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)
- [audit-log.repository.ts:7-23](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L7-L23)
- [compliance.service.ts:251-258](file://apps/api/src/modules/compliance/compliance.service.ts#L251-L258)
- [moderation.service.ts:106-112](file://apps/api/src/modules/moderation/moderation.service.ts#L106-L112)

## Architecture Overview
The privacy architecture centers on:
- Minimal data collection at ingestion (sanitization and hashing)
- Privacy-safe storage (hashed identifiers, optional GPS with consent)
- Risk-aware processing (frequency anomalies, suspect marking)
- Append-only audit trails for compliance and traceability
- Public response safety (only sanitized, non-sensitive outcomes)

```mermaid
sequenceDiagram
participant Client as "Client"
participant Controller as "VerifyController"
participant Guard as "VerifyRateLimitGuard"
participant Anti as "AntiCloneScanCounterService"
participant Core as "QrCoreService"
participant Scan as "ScanService"
participant Repo as "PrismaScanLogRepository"
participant Audit as "PrismaAuditLogger"
participant Comp as "ComplianceService"
Client->>Controller : GET /v1/verify/ : publicCode
Controller->>Guard : check rate limit
Guard-->>Controller : allowed/denied
Controller->>Anti : recordScan(publicCode, qrCodeId)
Anti-->>Controller : count, exceeded, lockAcquired
Controller->>Core : verifyQrCodeDetailed(publicCode)
Core-->>Controller : {response, qrStatus, qrCodeId}
alt exceeded and lock acquired
Controller->>Core : markSuspect(publicCode, reason)
Core-->>Controller : suspect status
end
Controller->>Scan : recordVerifyScan(request, result, qrCodeId, publicCode, qrStatus)
Scan->>Repo : append({... ipHash, deviceFingerprintHash, ...})
Repo-->>Scan : ScanLogRecord
Controller->>Audit : append(trace audit)
Audit-->>Controller : AuditLogEntry
Controller-->>Client : PublicVerifyResponse (safe outcome)
Comp-->>Client : Compliance traces (sanitized summaries)
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)
- [compliance.service.ts:16-65](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L65)

## Detailed Component Analysis

### Request Sanitization and Minimal Data Collection
- Purpose: Capture only necessary context while minimizing PII.
- Mechanisms:
  - Client IP extraction with proxy support and fallbacks.
  - Header sanitization with trimming and length limits.
  - Optional device fingerprint header; otherwise composed from IP and user agent.
  - Optional GPS coordinates gated by explicit consent and validated for range.
  - Optional authenticated user ID from request context.
- Implications:
  - Reduces risk of exposing raw PII in logs and databases.
  - Consent-based GPS ensures lawful processing where applicable.

```mermaid
flowchart TD
Start(["Sanitize Request"]) --> GetIP["Extract IP<br/>x-forwarded-for or remoteAddress"]
GetIP --> UA["Sanitize User-Agent"]
UA --> FP["Read x-device-fingerprint or compose from IP+UA"]
FP --> GPS["Check x-gps-consent=true"]
GPS --> GPSValid{"Valid numeric lat/long?"}
GPSValid --> |No| SkipGPS["Omit GPS"]
GPSValid --> |Yes| UseGPS["Include GPS"]
SkipGPS --> BuildCtx["Build SanitizedRequestContext"]
UseGPS --> BuildCtx
BuildCtx --> End(["Return Context"])
```

**Diagram sources**
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)

**Section sources**
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)

### Privacy-Preserving Scan Logging
- Purpose: Log verification events without retaining raw PII.
- Mechanisms:
  - Hashed identifiers: ipHash, deviceFingerprintHash.
  - Optional GPS stored with consent flag and validated ranges.
  - Timestamped scan logs with result and QR status.
  - Risk events recorded separately with deduplication keys.
- Storage:
  - Prisma-backed repository persists sanitized scan logs and risk events.
  - Indexes on hashed identifiers and timestamps enable efficient queries without exposing raw PII.

```mermaid
classDiagram
class ScanService {
+recordVerifyScan(input) ScanLogRecord
+countRecentScans(publicCode, windowSeconds, now) number
+recordRiskEvent(input) ScanRiskEventRecord
}
class PrismaScanLogRepository {
+append(input) ScanLogRecord
+countRecentByPublicCode(input) number
+appendRiskEvent(input) ScanRiskEventRecord
}
class RequestSanitizer {
+sanitizeRequestContext(request) SanitizedRequestContext
+getClientIp(request) string
}
ScanService --> PrismaScanLogRepository : "persists"
ScanService --> RequestSanitizer : "sanitizes context"
```

**Diagram sources**
- [scan.service.ts:8-57](file://apps/api/src/modules/scan/scan.service.ts#L8-L57)
- [scan.repository.ts:101-187](file://apps/api/src/modules/scan/scan.repository.ts#L101-L187)
- [request-sanitizer.ts:14-66](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L66)

**Section sources**
- [scan.service.ts:18-33](file://apps/api/src/modules/scan/scan.service.ts#L18-L33)
- [scan.repository.ts:104-145](file://apps/api/src/modules/scan/scan.repository.ts#L104-L145)
- [schema.prisma:645-670](file://prisma/schema.prisma#L645-L670)

### Anti-Clone Scanning and Frequency Anomaly Detection
- Purpose: Detect and mitigate high-frequency scanning that may indicate abuse.
- Mechanisms:
  - Per-window counters keyed by public code.
  - Lock acquisition to mark suspect QR codes when thresholds are exceeded.
  - Risk event recording with dedupe key to avoid duplicates.
  - Evaluation service compares observed count against configured thresholds.

```mermaid
flowchart TD
Enter(["recordScan(publicCode, qrCodeId)"]) --> Window["Compute windowStart from now and windowSeconds"]
Window --> Keys["counterKey=qrscan:{publicCode}:{windowStart}<br/>lockKey=qrscan:suspect-lock:{qrCodeId}:{windowStart}"]
Keys --> Incr["INCR counterKey"]
Incr --> First{"First increment?"}
First --> |Yes| Expire["EXPIRE counterKey windowSeconds*2"]
First --> |No| CheckMax{"count > maxScans?"}
Expir --> CheckMax
CheckMax --> |No| Allow["Return available=true, count"]
CheckMax --> |Yes| Lock["SET lockKey NX EX windowSeconds*2"]
Lock --> Acquired{"lock acquired?"}
Acquired --> |Yes| Mark["Mark QR suspect and update response"]
Acquired --> |No| Exceeded["Return exceeded=true, available=true"]
Allow --> End(["Result"])
Exceeded --> End
Mark --> End
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)

**Section sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [scan-frequency-anomaly.service.ts:17-22](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L17-L22)
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)

### Audit Logging and Compliance Tracing
- Purpose: Maintain append-only audit trails for compliance and investigations.
- Mechanisms:
  - Audit logger appends structured entries with actor, action, entity, and metadata.
  - Prisma-backed repository stores entries with ordering and filtering capabilities.
  - Compliance service writes trace audits for QR batches, print jobs, QR codes, sellers, and products.
  - Moderation service audits decisions and status transitions.

```mermaid
sequenceDiagram
participant Actor as "Actor"
participant Comp as "ComplianceService"
participant Audit as "PrismaAuditLogger"
participant Repo as "PrismaAuditLogRepository"
Actor->>Comp : Request trace (batch/job/code/seller/product)
Comp->>Audit : append({actorId, action : COMPLIANCE_TRACE_VIEWED, entityType, entityId})
Audit->>Repo : create(entry)
Repo-->>Audit : AuditLogEntry
Audit-->>Comp : AuditLogEntry
Comp-->>Actor : Sanitized timeline and summaries
```

**Diagram sources**
- [compliance.service.ts:251-258](file://apps/api/src/modules/compliance/compliance.service.ts#L251-L258)
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)
- [audit-log.repository.ts:7-23](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L7-L23)

**Section sources**
- [prisma-audit.logger.ts:9-11](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L9-L11)
- [audit-log.repository.ts:7-23](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L7-L23)
- [compliance.service.ts:16-65](file://apps/api/src/modules/compliance/compliance.service.ts#L16-L65)
- [moderation.service.ts:106-112](file://apps/api/src/modules/moderation/moderation.service.ts#L106-L112)

### Public Response Safety and Data Exposure Prevention
- Principle: Public endpoints return only sanitized, non-sensitive outcomes.
- Mechanisms:
  - Verify endpoint returns a public verification response derived from internal verification.
  - Suspect marking updates the public response without leaking internal details.
  - Compliance traces and moderation decisions are sanitized before being returned to authorized actors.

```mermaid
flowchart TD
VStart(["Verify(publicCode)"]) --> Verify["Verify QR (internal)"]
Verify --> Eligible{"Eligible for frequency check?"}
Eligible --> |No| LogOnly["Record scan log"]
Eligible --> |Yes| Anti["Anti-clone scan counter"]
Anti --> Exceeded{"Exceeded threshold?"}
Exceeded --> |No| LogOnly
Exceeded --> |Yes| Mark["Mark suspect (internal)"]
LogOnly --> SafeResp["Return sanitized PublicVerifyResponse"]
Mark --> SafeResp
```

**Diagram sources**
- [verify.controller.ts:24-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L24-L83)

**Section sources**
- [verify.controller.ts:24-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L24-L83)

## Dependency Analysis
- VerifyController depends on:
  - QrCoreService for verification and optional suspect marking
  - AntiCloneScanCounterService for anomaly detection
  - ScanService for privacy-preserving logging
  - PrismaAuditLogger for trace auditing
- ScanService depends on:
  - RequestSanitizer for sanitized context
  - PrismaScanLogRepository for persistence
- ComplianceService depends on:
  - PrismaAuditLogger for trace audits
  - Prisma repositories for entity data and timelines

```mermaid
graph LR
VC["VerifyController"] --> AS["AntiCloneScanCounterService"]
VC --> SS["ScanService"]
VC --> AL["PrismaAuditLogger"]
SS --> RS["RequestSanitizer"]
SS --> PR["PrismaScanLogRepository"]
AL --> AR["PrismaAuditLogRepository"]
Comp["ComplianceService"] --> AL
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [scan.service.ts:9-10](file://apps/api/src/modules/scan/scan.service.ts#L9-L10)
- [prisma-audit.logger.ts:7-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L7-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

**Section sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [scan.service.ts:9-10](file://apps/api/src/modules/scan/scan.service.ts#L9-L10)
- [prisma-audit.logger.ts:7-12](file://apps/api/src/modules/qr-core/prisma-audit.logger.ts#L7-L12)
- [audit-log.repository.ts:4-52](file://apps/api/src/modules/audit-log/audit-log.repository.ts#L4-L52)

## Performance Considerations
- Redis-backed counters:
  - Efficient per-window counting and locking for anomaly detection.
  - Graceful degradation to local counters when Redis is unavailable.
- Hashing:
  - SHA-256 hashing of IPs and device fingerprints enables indexing without storing raw PII.
- Database indexing:
  - Indexes on hashed identifiers and timestamps optimize lookups while preserving privacy.
- Rate limiting:
  - Per-IP rate limiting reduces load and protects against abuse during verification.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Redis unavailability:
  - Anti-clone and rate limiting services fall back to local memory counters and log warnings.
  - Verify endpoint continues to operate; suspect marking is skipped.
- Duplicate risk events:
  - Dedupe keys prevent duplicate risk events; repository handles unique constraint errors gracefully.
- GPS consent missing:
  - Without consent, GPS is omitted from scan logs; sanitization validates ranges when present.
- Public response anomalies:
  - Verify endpoint returns sanitized outcomes; suspect marking updates public response safely.

**Section sources**
- [anti-clone-scan-counter.service.ts:72-106](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L106)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)
- [request-sanitizer.ts:43-60](file://apps/api/src/modules/scan/request-sanitizer.ts#L43-L60)
- [verify.controller.ts:45-67](file://apps/api/src/modules/qr-core/verify.controller.ts#L45-L67)

## Conclusion
The platform implements robust privacy and data protection controls:
- Minimal data collection with sanitization and consent gating
- Privacy-preserving logging using hashed identifiers
- Risk-aware scanning with anomaly detection and suspect marking
- Append-only audit trails for compliance and traceability
- Public response safety ensuring sensitive information is not exposed
- Moderation and compliance workflows supporting governance and oversight

These mechanisms collectively support responsible data handling and facilitate compliance with privacy frameworks.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Data Governance and Regulatory Considerations
- Lawfulness, fairness, and transparency:
  - Public verification outcomes are sanitized; internal risk and audit logs are retained for governance.
- Purpose limitation:
  - Scan logs and risk events are collected solely for anti-abuse and traceability.
- Data minimization:
  - Only hashed identifiers and consented GPS are persisted; optional authenticated user ID is included when available.
- Storage limitation:
  - Retention policies should be defined at deployment level; current schema supports long-term audit trails.
- Integrity and confidentiality:
  - Hashing and indexing preserve data utility while protecting privacy.
- Accountability:
  - Audit logs and compliance traces enable oversight and demonstrate adherence to policies.

[No sources needed since this section provides general guidance]