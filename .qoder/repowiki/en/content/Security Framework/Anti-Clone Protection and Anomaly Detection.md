# Anti-Clone Protection and Anomaly Detection

<cite>
**Referenced Files in This Document**
- [anti-clone-scan-counter.service.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
- [scan.service.ts](file://apps/api/src/modules/scan/scan.service.ts)
- [scan.repository.ts](file://apps/api/src/modules/scan/scan.repository.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [request-sanitizer.ts](file://apps/api/src/modules/scan/request-sanitizer.ts)
- [scan.module.ts](file://apps/api/src/modules/scan/scan.module.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [app.module.ts](file://apps/api/src/app.module.ts)
- [anti-clone-scan-counter.service.spec.ts](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.spec.ts)
- [scan-frequency-anomaly.service.spec.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.spec.ts)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [lifecycle.ts](file://packages/qr-core/src/lifecycle.ts)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [System Architecture](#system-architecture)
3. [Core Components](#core-components)
4. [Redis-Based Atomic Counter Implementation](#redis-based-atomic-counter-implementation)
5. [Window-Based Rate Calculation](#window-based-rate-calculation)
6. [Threshold-Based Anomaly Detection](#threshold-based-anomaly-detection)
7. [Suspect QR Marking Process](#suspect-qr-marking-process)
8. [Lock Acquisition Mechanisms](#lock-acquisition-mechanisms)
9. [Audit Logging for Suspicious Activities](#audit-logging-for-suspicious-activities)
10. [Scan Risk Event Generation and Deduplication](#scan-risk-event-generation-and-deduplication)
11. [Privacy-Preserving Scan Logging](#privacy-preserving-scan-logging)
12. [Configuration Parameters](#configuration-parameters)
13. [Performance Optimization](#performance-optimization)
14. [Monitoring Approaches](#monitoring-approaches)
15. [Troubleshooting Guide](#troubleshooting-guide)
16. [Conclusion](#conclusion)

## Introduction

The anti-clone protection system is designed to detect and prevent fraudulent QR code scanning activities by implementing real-time frequency monitoring and anomaly detection. This system operates as a critical security layer within the verification workflow, providing automated protection against cloning attempts while maintaining privacy and system reliability.

The system combines multiple detection mechanisms including Redis-based atomic counters for precise frequency tracking, window-based rate calculations for temporal analysis, and threshold-based anomaly detection for identifying suspicious patterns. It seamlessly integrates with the existing QR verification infrastructure while providing robust protection against sophisticated attack vectors.

## System Architecture

The anti-clone protection system follows a modular architecture that integrates tightly with the QR verification workflow. The system consists of several key components working together to provide comprehensive protection against clone attacks.

```mermaid
graph TB
subgraph "API Layer"
VC[VerifyController]
VRLG[VerifyRateLimitGuard]
end
subgraph "Scan Protection Layer"
ACS[AntiCloneScanCounterService]
SFA[ScanFrequencyAnomalyService]
RS[Redis Service]
end
subgraph "Data Layer"
SS[ScanService]
SR[ScanRepository]
PR[Prisma Service]
end
subgraph "QR Core Layer"
QCS[QrCoreService]
QR[QR Repository]
end
VC --> VRLG
VC --> ACS
ACS --> RS
VC --> SS
SS --> SR
SR --> PR
VC --> QCS
QCS --> QR
style RS fill:#ffeb3b
style QCS fill:#4caf50
style SS fill:#2196f3
```

**Diagram sources**
- [verify.controller.ts:13-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L83)
- [anti-clone-scan-counter.service.ts:27-127](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L27-L127)
- [scan.service.ts:8-57](file://apps/api/src/modules/scan/scan.service.ts#L8-L57)

The architecture demonstrates a clear separation of concerns with the verification controller orchestrating the entire flow, the anti-clone services providing detection capabilities, and the data layer handling persistence and privacy protection.

**Section sources**
- [verify.controller.ts:13-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L83)
- [scan.module.ts:8-24](file://apps/api/src/modules/scan/scan.module.ts#L8-L24)
- [qr-core.module.ts:19-52](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L52)

## Core Components

The anti-clone protection system comprises several specialized components that work together to provide comprehensive fraud detection and prevention capabilities.

### AntiCloneScanCounterService

The primary component responsible for tracking QR scan frequencies using Redis atomic operations. This service implements window-based counting with automatic lock acquisition for suspicious activities.

### ScanFrequencyAnomalyService

Provides threshold-based anomaly detection logic that evaluates scan patterns against configured limits to identify potentially fraudulent activities.

### ScanService

Handles the recording of verification scans with privacy-preserving data collection and generates risk events for suspicious activities.

### ScanRepository

Manages data persistence for scan logs and risk events with support for both in-memory and database-backed storage.

**Section sources**
- [anti-clone-scan-counter.service.ts:27-127](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L27-L127)
- [scan-frequency-anomaly.service.ts:15-36](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L15-L36)
- [scan.service.ts:8-57](file://apps/api/src/modules/scan/scan.service.ts#L8-L57)
- [scan.repository.ts:47-51](file://apps/api/src/modules/scan/scan.repository.ts#L47-L51)

## Redis-Based Atomic Counter Implementation

The Redis-based atomic counter implementation provides thread-safe, distributed frequency tracking essential for effective anti-clone protection. The system uses Redis INCR operations combined with EXPIRE commands to maintain accurate counts within configurable time windows.

### Counter Key Structure

The system employs a hierarchical key structure that ensures proper isolation and efficient cleanup:

```
Counter Key: qrscan:{publicCode}:{windowStart}
Lock Key: qrscan:suspect-lock:{qrCodeId}:{windowStart}
Dedupe Key: SCAN_FREQUENCY:{qrCodeId}:{windowStart}
```

### Atomic Operations Flow

```mermaid
sequenceDiagram
participant Client as Client
participant Service as AntiCloneScanCounterService
participant Redis as Redis
participant QrCore as QrCoreService
Client->>Service : recordScan(publicCode, qrCodeId)
Service->>Redis : INCR counterKey
Redis-->>Service : count
Service->>Redis : EXPIRE counterKey (windowSeconds * 2)
alt count <= maxScans
Service-->>Client : available=true, exceeded=false
else count > maxScans
Service->>Redis : SET lockKey NX EX (windowSeconds * 2)
Redis-->>Service : lockResult
Service->>QrCore : markSuspect() if lock acquired
Service-->>Client : available=true, exceeded=true, lockAcquired=lockResult
end
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)

The atomic operations ensure that concurrent requests are properly handled without race conditions, providing reliable frequency tracking across distributed systems.

**Section sources**
- [anti-clone-scan-counter.service.ts:53-107](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L107)
- [anti-clone-scan-counter.service.ts:130-138](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L130-L138)

## Window-Based Rate Calculation

The system implements precise window-based rate calculation using time-based key partitioning. This approach ensures that frequency analysis considers only recent activity within configurable time periods.

### Window Calculation Logic

The window calculation divides the current epoch time by the configured window duration and rounds down to create discrete time buckets:

```mermaid
flowchart TD
Start([Scan Request]) --> GetTime["Get Current Time (epoch ms)"]
GetTime --> CalcSeconds["Convert to Seconds"]
CalcSeconds --> CalcWindow["Calculate Window: floor(epochSeconds / windowSeconds)"]
CalcWindow --> RoundWindow["Multiply by windowSeconds: floor * windowSeconds"]
RoundWindow --> CreateKey["Create Keys with Window Start"]
CreateKey --> End([Complete])
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:130-133](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L130-L133)

### Key Generation Strategy

Each scan generates three related keys that work together to provide comprehensive tracking:

1. **Counter Key**: Tracks total scans within the window
2. **Lock Key**: Prevents multiple suspect markings during the same window
3. **Dedupe Key**: Enables risk event deduplication across the same window

**Section sources**
- [anti-clone-scan-counter.service.ts:53-70](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L53-L70)
- [anti-clone-scan-counter.service.ts:130-133](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L130-L133)

## Threshold-Based Anomaly Detection

The anomaly detection system evaluates scan patterns against configurable thresholds to identify potentially fraudulent activities. This dual-layer approach combines immediate detection with persistent monitoring.

### Detection Logic

```mermaid
flowchart TD
ScanRequest[Scan Request] --> CheckEligible{QR Status Eligible?}
CheckEligible --> |No| Allow[Allow Verification]
CheckEligible --> |Yes| GetCounts[Get Window Counts]
GetCounts --> Compare{count > maxScans?}
Compare --> |No| Allow
Compare --> |Yes| CheckLock{Lock Acquired?}
CheckLock --> |No| Allow
CheckLock --> |Yes| MarkSuspect[Mark QR Suspect]
MarkSuspect --> GenerateEvent[Generate Risk Event]
GenerateEvent --> Allow
Allow --> End[Complete]
```

**Diagram sources**
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)

### Eligibility Criteria

The system only performs frequency checks for QR codes in specific statuses to avoid unnecessary processing and potential false positives.

**Section sources**
- [verify.controller.ts:39-68](file://apps/api/src/modules/qr-core/verify.controller.ts#L39-L68)
- [scan-frequency-anomaly.service.ts:17-22](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L17-L22)

## Suspect QR Marking Process

The suspect QR marking process represents the primary response action when scan frequency exceeds configured thresholds. This process involves multiple safety checks and audit logging to ensure proper handling of suspicious activities.

### Marking Workflow

```mermaid
sequenceDiagram
participant Controller as VerifyController
participant AntiClone as AntiCloneService
participant QrCore as QrCoreService
participant Audit as AuditLogger
participant Repository as QR Repository
Controller->>AntiClone : recordScan()
AntiClone-->>Controller : exceeded=true, lockAcquired=true
Controller->>QrCore : markSuspect(publicCode, actor)
QrCore->>Repository : update status to SUSPECT
Repository-->>QrCore : success
QrCore->>Audit : log status change
Audit-->>QrCore : audit recorded
QrCore-->>Controller : suspect QR object
```

**Diagram sources**
- [verify.controller.ts:45-52](file://apps/api/src/modules/qr-core/verify.controller.ts#L45-L52)
- [qr-core.service.ts:255-257](file://packages/qr-core/src/qr-core.service.ts#L255-L257)

### Idempotency Guarantees

The QR core service ensures idempotent suspect marking, preventing duplicate status changes and maintaining system consistency even under high-frequency attack scenarios.

**Section sources**
- [verify.controller.ts:45-52](file://apps/api/src/modules/qr-core/verify.controller.ts#L45-L52)
- [qr-core.service.ts:255-257](file://packages/qr-core/src/qr-core.service.ts#L255-L257)
- [lifecycle.ts:24-32](file://packages/qr-core/src/lifecycle.ts#L24-L32)

## Lock Acquisition Mechanisms

The lock acquisition mechanism prevents multiple suspect markings during the same time window, ensuring that each suspicious activity triggers only a single protective action. This mechanism uses Redis SET with NX (Not eXisting) semantics for atomic lock creation.

### Lock Strategy

The system implements a two-tier locking approach:

1. **Atomic Lock Creation**: Uses Redis SET with NX condition to ensure only one lock per window
2. **Automatic Expiration**: Locks expire automatically after the window period plus safety margin
3. **Idempotent Behavior**: Subsequent attempts within the same window return null, preventing duplicate actions

### Lock Key Management

```mermaid
classDiagram
class AntiCloneScanCounterService {
+recordScan(input) AntiCloneScanResult
-redis AntiCloneRedisClient
-getWindowSeconds() number
-getMaxScans() number
}
class AntiCloneRedisClient {
<<interface>>
+incr(key string) Promise~number~
+expire(key string, seconds number) Promise~unknown~
+set(key string, value string, expiryMode string, seconds number, condition string) Promise~"OK"|null~
}
class RedisLock {
+key : string
+acquire() Promise~boolean~
+release() Promise~void~
+extend(ttl number) Promise~void~
}
AntiCloneScanCounterService --> AntiCloneRedisClient : "uses"
AntiCloneScanCounterService --> RedisLock : "implements"
```

**Diagram sources**
- [anti-clone-scan-counter.service.ts:6-12](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L6-L12)
- [anti-clone-scan-counter.service.ts:92-99](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L92-L99)

**Section sources**
- [anti-clone-scan-counter.service.ts:92-99](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L92-L99)

## Audit Logging for Suspicious Activities

The system maintains comprehensive audit trails for all suspicious activities, providing detailed forensic data for security analysis and compliance requirements. Audit logging occurs at multiple levels to capture complete context of suspicious events.

### Audit Trail Components

The audit system captures detailed information about each suspicious activity:

- **QR Code Identity**: Public code and internal QR code ID
- **Scan Context**: IP address, user agent, device fingerprint
- **Timing Information**: Exact timestamps and window boundaries
- **Action Taken**: Status changes and protective measures
- **Detection Parameters**: Threshold values and configuration used

### Privacy-Protected Audit Data

All audit records maintain privacy by storing hashed identifiers instead of raw personal information, ensuring compliance with data protection regulations while preserving analytical value.

**Section sources**
- [qr-core.service.ts:255-257](file://packages/qr-core/src/qr-core.service.ts#L255-L257)

## Scan Risk Event Generation and Deduplication

The risk event system creates structured notifications for suspicious activities while implementing robust deduplication strategies to prevent event flooding during sustained attack scenarios.

### Risk Event Lifecycle

```mermaid
sequenceDiagram
participant Controller as VerifyController
participant AntiClone as AntiCloneService
participant ScanService as ScanService
participant Repo as ScanRepository
participant DB as Database
Controller->>AntiClone : recordScan()
AntiClone-->>Controller : exceeded=true, lockAcquired=true
Controller->>ScanService : recordRiskEvent()
ScanService->>Repo : appendRiskEvent()
Repo->>DB : INSERT risk_event
DB-->>Repo : success
Repo-->>ScanService : risk_event_record
ScanService-->>Controller : event created
```

**Diagram sources**
- [verify.controller.ts:78-80](file://apps/api/src/modules/qr-core/verify.controller.ts#L78-L80)
- [scan.service.ts:50-52](file://apps/api/src/modules/scan/scan.service.ts#L50-L52)

### Deduplication Strategies

The system implements multiple layers of deduplication:

1. **Database-Level Constraints**: Unique constraints prevent duplicate risk events
2. **Application-Level Caching**: In-memory deduplication reduces database load
3. **Window-Based Isolation**: Events are isolated by time windows to prevent cross-window duplication

**Section sources**
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)
- [scan.repository.ts:74-90](file://apps/api/src/modules/scan/scan.repository.ts#L74-L90)

## Privacy-Preserving Scan Logging

The scan logging system implements comprehensive privacy protection measures while maintaining operational effectiveness. All personally identifiable information is processed through cryptographic hashing to ensure compliance with privacy regulations.

### Privacy Protection Mechanisms

```mermaid
flowchart TD
RawData[Raw Request Data] --> Sanitize[Sanitize Headers]
Sanitize --> HashIP[Hash IP Address]
Sanitize --> HashDevice[Hash Device Fingerprint]
Sanitize --> ExtractGPS[Extract GPS Consent]
HashIP --> Store[Store Hashed Values]
HashDevice --> Store
ExtractGPS --> Store
Store --> Complete[Privacy-Preserving Log]
```

**Diagram sources**
- [request-sanitizer.ts:14-26](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L26)
- [scan.service.ts:21-32](file://apps/api/src/modules/scan/scan.service.ts#L21-L32)

### Data Collection Scope

The system collects only necessary information for security purposes:

- **IP Address**: Hashed for pattern analysis
- **Device Fingerprint**: Composite hash of IP and user agent
- **User Agent**: Standard header for behavioral analysis
- **GPS Coordinates**: Collected only with explicit consent
- **User ID**: Available when authenticated

**Section sources**
- [request-sanitizer.ts:14-26](file://apps/api/src/modules/scan/request-sanitizer.ts#L14-L26)
- [scan.service.ts:21-32](file://apps/api/src/modules/scan/scan.service.ts#L21-L32)

## Configuration Parameters

The system provides extensive configuration options through environment variables, allowing operators to tune detection sensitivity and performance characteristics for their specific deployment requirements.

### Anti-Clone Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| ANTI_CLONE_WINDOW_SECONDS | 60 | Time window for frequency analysis in seconds |
| ANTI_CLONE_MAX_SCANS_PER_WINDOW | 5 | Maximum scans allowed per window before triggering protection |
| SCAN_FREQUENCY_WINDOW_SECONDS | 60 | Alternative window configuration parameter |
| SCAN_FREQUENCY_MAX_SCANS | 5 | Alternative maximum scans parameter |

### Rate Limit Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| RATE_LIMIT_WINDOW_SECONDS | 60 | Verification rate limit window in seconds |
| RATE_LIMIT_MAX_REQUESTS | 60 | Maximum verification requests per window |
| RATE_LIMIT_VERIFY_WINDOW_SECONDS | 60 | Verification-specific window override |
| RATE_LIMIT_VERIFY_MAX_REQUESTS | 60 | Verification-specific request limit override |

### Redis Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| REDIS_URL | Not set | Redis connection string for anti-clone features |
| RATE_LIMIT_DISABLED | Not set | Disable rate limiting when set to 'true' |

### Repository Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| USE_IN_MEMORY_REPOSITORIES | Not set | Use in-memory repositories for testing when set to 'true' |

**Section sources**
- [anti-clone-scan-counter.service.ts:109-121](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L109-L121)
- [scan-frequency-anomaly.service.ts:24-30](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts#L24-L30)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [redis-rate-limit.service.ts:9-17](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L9-L17)

## Performance Optimization

The system implements several performance optimization strategies to handle high-volume traffic while maintaining detection accuracy and system responsiveness.

### Redis Optimization Strategies

1. **Connection Pooling**: Single Redis client shared across all operations
2. **Minimal Network Calls**: Combined atomic operations reduce round trips
3. **Automatic Cleanup**: Expire keys prevent memory accumulation
4. **Graceful Degradation**: Non-critical failures don't block verification

### Memory Management

The system minimizes memory footprint through:

- **Lazy Loading**: Redis connections established only when needed
- **Efficient Data Structures**: Minimal state tracking per operation
- **Garbage Collection Friendly**: Short-lived objects for temporary operations

### Caching Strategies

- **Local Rate Limiting**: Fallback to in-memory counters when Redis unavailable
- **Result Caching**: Window calculations cached for repeated operations
- **Configuration Caching**: Environment variables read once and cached

**Section sources**
- [redis-rate-limit.service.ts:41-55](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L41-L55)
- [anti-clone-scan-counter.service.ts:40-51](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L40-L51)

## Monitoring Approaches

The system provides comprehensive monitoring capabilities through multiple channels, enabling operators to track system health, detection effectiveness, and security incidents.

### Metrics Collection

Key metrics tracked include:

- **Scan Volume**: Total verification requests per time period
- **Detection Rate**: Percentage of suspicious activities detected
- **False Positive Rate**: Incidents where legitimate users triggered alerts
- **System Availability**: Redis connectivity and response times
- **Processing Latency**: Time from request to response

### Alerting Configuration

The system supports various alerting mechanisms:

- **Threshold-Based Alerts**: Automatic notifications for unusual activity patterns
- **Manual Review Workflows**: Cases requiring human intervention
- **Integration Hooks**: Webhook notifications for external security systems

### Logging Strategy

Comprehensive logging covers:

- **Operational Logs**: System health and performance metrics
- **Security Logs**: All suspicious activity detection and response
- **Audit Trails**: Complete history of QR status changes and administrative actions
- **Debug Information**: Detailed traces for troubleshooting and development

**Section sources**
- [anti-clone-scan-counter.service.ts:72-106](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L106)
- [scan.repository.ts:158-186](file://apps/api/src/modules/scan/scan.repository.ts#L158-L186)

## Troubleshooting Guide

This section provides guidance for diagnosing and resolving common issues with the anti-clone protection system.

### Redis Connectivity Issues

**Symptoms**: Anti-clone features disabled, warnings in logs about Redis unavailability

**Diagnosis Steps**:
1. Verify REDIS_URL environment variable is set correctly
2. Test Redis server accessibility from application host
3. Check network connectivity and firewall rules
4. Monitor Redis server resource utilization

**Resolution Actions**:
1. Correct Redis connection string in environment variables
2. Scale Redis resources if experiencing high load
3. Implement Redis clustering for high availability
4. Configure proper connection pooling parameters

### Configuration Problems

**Symptoms**: Unexpected detection thresholds or timing issues

**Diagnosis Steps**:
1. Verify environment variables are properly formatted as positive numbers
2. Check for conflicting configuration parameters
3. Validate time zone settings affecting window calculations
4. Confirm Redis expiration settings align with detection windows

**Resolution Actions**:
1. Correct environment variable values to positive numeric formats
2. Remove conflicting configuration overrides
3. Align system time with UTC for consistent window calculations
4. Adjust Redis TTL settings to match detection requirements

### Performance Degradation

**Symptoms**: Increased response times or detection failures under load

**Diagnosis Steps**:
1. Monitor Redis server performance metrics
2. Check application memory usage patterns
3. Analyze database query performance
4. Review network latency between services

**Resolution Actions**:
1. Scale Redis infrastructure horizontally
2. Implement connection pooling and reuse
3. Optimize database queries and indexing
4. Add caching layers for frequently accessed data

**Section sources**
- [anti-clone-scan-counter.service.ts:72-106](file://apps/api/src/modules/scan/anti-clone-scan-counter.service.ts#L72-L106)
- [redis-rate-limit.service.ts:32-34](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L32-L34)

## Conclusion

The anti-clone protection system provides a comprehensive, privacy-preserving solution for detecting and preventing QR code cloning attacks. Through its combination of Redis-based atomic counters, window-based rate analysis, and threshold-based anomaly detection, the system offers robust protection against sophisticated fraud attempts while maintaining operational efficiency and user privacy.

The modular architecture ensures easy integration with existing systems while providing flexibility for customization and scaling. The comprehensive privacy protection measures, including cryptographic hashing and consent-based GPS collection, demonstrate commitment to user privacy and regulatory compliance.

Key strengths of the system include its graceful degradation capabilities when Redis is unavailable, its idempotent design preventing duplicate actions, and its comprehensive audit trail supporting forensic analysis and compliance requirements. The extensive configuration options allow operators to fine-tune detection sensitivity for their specific threat landscape and operational requirements.

Future enhancements could include machine learning-based anomaly detection, enhanced behavioral analysis, and integration with external threat intelligence feeds to further strengthen the protection against evolving attack vectors.