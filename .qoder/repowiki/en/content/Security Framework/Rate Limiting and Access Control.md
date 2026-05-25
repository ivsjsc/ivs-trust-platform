# Rate Limiting and Access Control

<cite>
**Referenced Files in This Document**
- [verify-rate-limit.guard.ts](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts)
- [redis-rate-limit.service.ts](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [request-sanitizer.ts](file://apps/api/src/modules/scan/request-sanitizer.ts)
- [auth.module.ts](file://apps/api/src/modules/auth/auth.module.ts)
- [firebase-auth.guard.ts](file://packages/auth-core/src/firebase-auth.guard.ts)
- [roles.guard.ts](file://packages/auth-core/src/roles.guard.ts)
- [admin.guard.ts](file://apps/api/src/modules/admin/admin.guard.ts)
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

## Introduction
This document explains the rate limiting and access control mechanisms implemented in the API module. It focuses on:
- The VerifyRateLimitGuard that enforces per-IP rate limits for verification endpoints
- The Redis-based rate limiting service and its local fallback behavior
- Configurable parameters for rate limiting windows and request counts
- Integration with authentication and role-based access control
- Security guard patterns, middleware behavior, and failure handling strategies
- Configuration options, performance characteristics, and monitoring considerations

## Project Structure
The rate limiting and access control features are primarily implemented in the QR Core module and integrated via the global AuthModule. The Verify controller applies the rate limit guard to the verification endpoint.

```mermaid
graph TB
subgraph "API Application"
AM["AppModule<br/>imports all modules"]
AUTH["AuthModule<br/>global guards"]
QRCORE["QrCoreModule<br/>VerifyController + guards + service"]
end
subgraph "Controllers"
VC["VerifyController<br/>GET /v1/verify/:publicCode"]
end
subgraph "Guards"
FRAG["FirebaseAuthGuard<br/>auth"]
RLG["RolesGuard<br/>RBAC"]
VRLG["VerifyRateLimitGuard<br/>rate limit"]
end
subgraph "Services"
RLS["RedisRateLimitService<br/>Redis incr + TTL"]
end
AM --> AUTH
AM --> QRCORE
QRCORE --> VC
AUTH --> FRAG
AUTH --> RLG
VC --> VRLG
VRLG --> RLS
```

**Diagram sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [qr-core.module.ts:19-25](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L25)
- [verify.controller.ts:13-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L24)
- [verify-rate-limit.guard.ts:7-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L7-L28)
- [redis-rate-limit.service.ts:5-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5-L35)

**Section sources**
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [qr-core.module.ts:19-25](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L25)
- [verify.controller.ts:13-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L13-L24)

## Core Components
- VerifyRateLimitGuard: Extracts client IP, reads rate limit window and max requests from environment, constructs a Redis key scoped to the IP, and delegates enforcement to RedisRateLimitService. Returns false and throws a Too Many Requests error when exceeding the limit.
- RedisRateLimitService: Uses Redis INCR and EXPIRE to maintain per-key counters within a sliding window. Falls back to an in-memory map when Redis is unavailable or disabled.
- VerifyController: Applies VerifyRateLimitGuard to the GET /v1/verify/:publicCode route and performs QR verification and optional anomaly detection.
- Authentication and RBAC: Global guards from AuthModule enforce Firebase authentication and role checks; AdminGuard demonstrates role-based enforcement for administrative endpoints.

**Section sources**
- [verify-rate-limit.guard.ts:7-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L7-L28)
- [redis-rate-limit.service.ts:5-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5-L35)
- [verify.controller.ts:22-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L24)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)

## Architecture Overview
The rate limiting and access control pipeline integrates at the HTTP request boundary:
- Authentication: FirebaseAuthGuard validates tokens and attaches user metadata to the request.
- Role-based access control: RolesGuard enforces required roles for protected handlers.
- Rate limiting: VerifyRateLimitGuard enforces per-IP limits for verification requests.
- Redis-based enforcement: RedisRateLimitService increments counters and sets expiration windows.

```mermaid
sequenceDiagram
participant C as "Client"
participant G as "FirebaseAuthGuard"
participant RG as "RolesGuard"
participant RL as "VerifyRateLimitGuard"
participant S as "RedisRateLimitService"
participant VC as "VerifyController"
C->>G : "HTTP request"
G-->>C : "Attach user or reject"
C->>RG : "Authorized request"
RG-->>C : "Allow or forbid by role"
C->>RL : "Call /v1/verify/ : publicCode"
RL->>S : "consume(key, limit, window)"
alt "Redis available"
S-->>RL : "count <= limit"
else "Redis unavailable"
S-->>RL : "fallback to local counter"
end
RL-->>VC : "Allow or throw TOO_MANY_REQUESTS"
VC-->>C : "Verification response"
```

**Diagram sources**
- [firebase-auth.guard.ts:33-89](file://packages/auth-core/src/firebase-auth.guard.ts#L33-L89)
- [roles.guard.ts:20-47](file://packages/auth-core/src/roles.guard.ts#L20-L47)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)
- [verify.controller.ts:22-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L24)

## Detailed Component Analysis

### VerifyRateLimitGuard
- Purpose: Enforce per-IP rate limits for verification requests.
- IP extraction: Uses getClientIp to derive the client’s effective IP address.
- Configuration: Reads window seconds and max requests from environment variables with sensible defaults.
- Key construction: Builds a Redis key scoped to the IP to isolate counters per client.
- Enforcement: Delegates to RedisRateLimitService.consume and throws a standardized Too Many Requests error when the limit is exceeded.

```mermaid
flowchart TD
Start(["canActivate"]) --> ReadEnv["Read window and limit from env"]
ReadEnv --> GetIP["Extract client IP"]
GetIP --> BuildKey["Build key 'rate-limit:verify:<ip>'"]
BuildKey --> Consume["RedisRateLimitService.consume(key, limit, window)"]
Consume --> Allowed{"Allowed?"}
Allowed --> |Yes| ReturnTrue["return true"]
Allowed --> |No| Throw429["throw TOO_MANY_REQUESTS"]
```

**Diagram sources**
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [request-sanitizer.ts:28-36](file://apps/api/src/modules/scan/request-sanitizer.ts#L28-L36)

**Section sources**
- [verify-rate-limit.guard.ts:7-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L7-L28)
- [request-sanitizer.ts:28-36](file://apps/api/src/modules/scan/request-sanitizer.ts#L28-L36)

### RedisRateLimitService
- Redis connectivity: Instantiates Redis only when REDIS_URL is present and rate limiting is not disabled.
- Counter semantics: Uses INCR to atomically increment the request count and EXPIRE to set the sliding window.
- Failure handling: Catches Redis errors and falls back to an in-memory local counter keyed by the same Redis key.
- Local fallback: Maintains a Map of counters with reset timestamps to emulate window semantics when Redis is unavailable.

```mermaid
classDiagram
class RedisRateLimitService {
-redis : Redis?
-localCounters : Map~string, CountWindow~
+consume(key, limit, windowSeconds) Promise~boolean~
+onModuleDestroy() Promise~void~
-consumeLocal(key, limit, windowSeconds) boolean
}
class CountWindow {
+count : number
+resetAt : number
}
RedisRateLimitService --> CountWindow : "uses for local fallback"
```

**Diagram sources**
- [redis-rate-limit.service.ts:5-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5-L35)

**Section sources**
- [redis-rate-limit.service.ts:5-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L5-L35)
- [redis-rate-limit.service.ts:41-55](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L41-L55)

### VerifyController Integration
- Guard application: The Verify controller applies VerifyRateLimitGuard to the verification endpoint.
- Public route decorator: The controller method is marked as public, allowing unauthenticated access to verification while still enforcing rate limits.
- Verification flow: After passing rate limits, the controller invokes QR core verification and optionally records risk events.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Ctrl as "VerifyController"
participant Guard as "VerifyRateLimitGuard"
participant Service as "RedisRateLimitService"
Client->>Ctrl : "GET /v1/verify/ : publicCode"
Ctrl->>Guard : "canActivate()"
Guard->>Service : "consume(rate-limit : verify : <ip>, limit, window)"
Service-->>Guard : "boolean"
Guard-->>Ctrl : "true or throws"
Ctrl-->>Client : "Verification result"
```

**Diagram sources**
- [verify.controller.ts:22-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L24)
- [verify-rate-limit.guard.ts:10-28](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L10-L28)
- [redis-rate-limit.service.ts:19-35](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L19-L35)

**Section sources**
- [verify.controller.ts:22-24](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L24)

### Authentication Guards and Role-Based Access Control
- Global guards registration: AuthModule registers FirebaseAuthGuard and RolesGuard globally so they apply to all routes unless overridden.
- FirebaseAuthGuard: Validates Authorization headers, verifies Firebase ID tokens, resolves user metadata, and attaches it to the request. Supports a test-mode bypass via insecure headers when enabled.
- RolesGuard: Enforces required roles using Reflect metadata; allows public routes when decorated accordingly.
- AdminGuard: Demonstrates role-based enforcement for administrative endpoints by checking OWNER or ADMIN roles.

```mermaid
classDiagram
class FirebaseAuthGuard {
+canActivate(context) Promise~boolean~
}
class RolesGuard {
+canActivate(context) Promise~boolean~
}
class AdminGuard {
+canActivate(context) Promise~boolean~
}
FirebaseAuthGuard <.. RolesGuard : "registered globally"
RolesGuard <.. AdminGuard : "role enforcement pattern"
```

**Diagram sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [firebase-auth.guard.ts:26-89](file://packages/auth-core/src/firebase-auth.guard.ts#L26-L89)
- [roles.guard.ts:17-47](file://packages/auth-core/src/roles.guard.ts#L17-L47)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)

**Section sources**
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)
- [firebase-auth.guard.ts:26-89](file://packages/auth-core/src/firebase-auth.guard.ts#L26-L89)
- [roles.guard.ts:17-47](file://packages/auth-core/src/roles.guard.ts#L17-L47)
- [admin.guard.ts:5-23](file://apps/api/src/modules/admin/admin.guard.ts#L5-L23)

## Dependency Analysis
- VerifyRateLimitGuard depends on RedisRateLimitService and request-sanitizer for IP extraction.
- VerifyController depends on VerifyRateLimitGuard and QR core services.
- AuthModule registers global guards that influence request flow before rate limiting.
- RedisRateLimitService depends on ioredis and environment configuration.

```mermaid
graph LR
VC["VerifyController"] --> VRLG["VerifyRateLimitGuard"]
VRLG --> RLS["RedisRateLimitService"]
VRLG --> RS["request-sanitizer"]
AM["AppModule"] --> AUTH["AuthModule"]
AUTH --> FRAG["FirebaseAuthGuard"]
AUTH --> RLG["RolesGuard"]
```

**Diagram sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [verify-rate-limit.guard.ts:8](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L8)
- [redis-rate-limit.service.ts:6](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L6)
- [request-sanitizer.ts:28-36](file://apps/api/src/modules/scan/request-sanitizer.ts#L28-L36)
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)

**Section sources**
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)
- [verify-rate-limit.guard.ts:8](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L8)
- [redis-rate-limit.service.ts:6](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L6)
- [request-sanitizer.ts:28-36](file://apps/api/src/modules/scan/request-sanitizer.ts#L28-L36)
- [app.module.ts:21-41](file://apps/api/src/app.module.ts#L21-L41)
- [auth.module.ts:52-69](file://apps/api/src/modules/auth/auth.module.ts#L52-L69)

## Performance Considerations
- Redis latency: The service uses a single INCR operation followed by EXPIRE when the counter is initialized. Keep window sizes reasonable to minimize key churn.
- Network resilience: Redis failures trigger immediate fallback to local memory counters. This avoids downtime but does not span multiple instances.
- Scaling across instances: Local fallback is per-process and not shared. For multi-instance deployments, rely on Redis for cross-instance coordination.
- Memory footprint: Local counters are stored in a Map. Long-running processes should monitor memory growth under sustained load.
- Environment tuning: Tune RATE_LIMIT_WINDOW_SECONDS and RATE_LIMIT_MAX_REQUESTS to balance user experience and abuse prevention.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Too Many Requests errors:
  - Cause: Exceeded configured limit within the window.
  - Action: Increase RATE_LIMIT_MAX_REQUESTS or RATE_LIMIT_WINDOW_SECONDS; adjust per endpoint if needed.
- Redis connectivity issues:
  - Symptom: Immediate fallback to local counters; rate limits not enforced across instances.
  - Action: Verify REDIS_URL and network connectivity; confirm RATE_LIMIT_DISABLED is not set to true.
- Authentication failures:
  - Symptom: Unauthorized or forbidden responses before rate limiting is reached.
  - Action: Confirm Authorization header format and token validity; check user resolution and roles.
- IP attribution:
  - Symptom: Misattribution due to proxies or headers.
  - Action: Ensure X-Forwarded-For is properly set by reverse proxy; validate getClientIp behavior in your deployment.

**Section sources**
- [verify-rate-limit.guard.ts:23-25](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L23-L25)
- [redis-rate-limit.service.ts:10-16](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L10-L16)
- [firebase-auth.guard.ts:63-89](file://packages/auth-core/src/firebase-auth.guard.ts#L63-L89)
- [roles.guard.ts:35-44](file://packages/auth-core/src/roles.guard.ts#L35-L44)
- [request-sanitizer.ts:28-36](file://apps/api/src/modules/scan/request-sanitizer.ts#L28-L36)

## Configuration Options
- Redis connectivity
  - REDIS_URL: Connection string for Redis. Required for Redis-backed rate limiting.
  - RATE_LIMIT_DISABLED: Set to true to disable rate limiting entirely (useful for testing).
- Rate limiting parameters
  - RATE_LIMIT_WINDOW_SECONDS: Sliding window duration in seconds for verification requests.
  - RATE_LIMIT_VERIFY_WINDOW_SECONDS: Endpoint-specific override for verification window.
  - RATE_LIMIT_MAX_REQUESTS: Maximum allowed requests per window per IP.
  - RATE_LIMIT_VERIFY_MAX_REQUESTS: Endpoint-specific override for verification limit.
- Authentication bypass (testing)
  - ALLOW_INSECURE_AUTH_HEADERS: When true and not in production, allows test-mode user injection via x-user-id header.

**Section sources**
- [redis-rate-limit.service.ts:10-16](file://apps/api/src/modules/qr-core/redis-rate-limit.service.ts#L10-L16)
- [verify-rate-limit.guard.ts:12-19](file://apps/api/src/modules/qr-core/verify-rate-limit.guard.ts#L12-L19)
- [firebase-auth.guard.ts:42-61](file://packages/auth-core/src/firebase-auth.guard.ts#L42-L61)

## Monitoring Capabilities
- Observability hooks:
  - RedisRateLimitService exposes consume as the central enforcement point; instrument around this method to capture successes, rejections, and fallbacks.
  - Add metrics for Redis availability and latency to detect degradation early.
- Logging:
  - Log rate limit rejections with client IP, key, and timestamps for incident analysis.
  - Track Redis errors and fallback transitions to assess reliability.
- Metrics to track:
  - Requests per second per IP
  - Percentage of fallbacks to local counters
  - Redis error rates and timeouts
  - Rejection counts by endpoint and IP

[No sources needed since this section provides general guidance]

## Conclusion
The system combines robust authentication and role-based access control with a resilient rate limiting mechanism. Redis-backed counters provide strong enforcement across instances, while a local fallback ensures basic protection during Redis outages. Proper configuration of window sizes and request limits, combined with monitoring and logging, enables secure and scalable enforcement tailored to verification workloads.