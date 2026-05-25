# System Health and Monitoring

<cite>
**Referenced Files in This Document**
- [health.controller.ts](file://apps/api/src/modules/health/health.controller.ts)
- [health.module.ts](file://apps/api/src/modules/health/health.module.ts)
- [app.module.ts](file://apps/api/src/app.module.ts)
- [decorators.ts](file://packages/auth-core/src/decorators.ts)
- [roles.guard.ts](file://packages/auth-core/src/roles.guard.ts)
- [scan-frequency-anomaly.service.ts](file://apps/api/src/modules/scan/scan-frequency-anomaly.service.ts)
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
This document provides API documentation for the system health and monitoring endpoints, focusing on the health check endpoint GET /health. It explains the endpoint's response format, its public accessibility, and how it integrates with load balancers and container orchestration platforms. It also outlines monitoring integration patterns, alerting configurations, and operational best practices derived from the repository's implementation.

## Project Structure
The health endpoint is implemented as part of the NestJS application and registered via the HealthModule. The endpoint is intentionally public and does not require authentication, enabling external systems to probe service health.

```mermaid
graph TB
subgraph "Application Modules"
HealthModule["HealthModule<br/>controllers: [HealthController]"]
HealthController["HealthController<br/>@Controller()<br/>@Public()<br/>GET /health"]
end
subgraph "Authentication Core"
PublicDecorator["@Public() decorator<br/>SetMetadata(PUBLIC_ROUTE_KEY, true)"]
RolesGuard["RolesGuard<br/>checks PUBLIC_ROUTE_KEY"]
end
subgraph "Application Bootstrap"
AppModule["AppModule<br/>imports: [HealthModule, ...]"]
end
AppModule --> HealthModule
HealthModule --> HealthController
HealthController --> PublicDecorator
PublicDecorator --> RolesGuard
```

**Diagram sources**
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

**Section sources**
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

## Core Components
- HealthController: Exposes the GET /health endpoint returning a minimal health status payload.
- HealthModule: Registers the HealthController as a NestJS module.
- @Public decorator: Marks routes as public, bypassing authentication guards.
- RolesGuard: Respects the public route metadata to allow unauthenticated access.

Key characteristics:
- Endpoint: GET /health
- Response: JSON object containing status and timestamp
- Authentication: Public (no authentication required)
- Availability: Designed for load balancer health probes and container orchestrator readiness/liveness checks

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

## Architecture Overview
The health endpoint participates in the application bootstrap through AppModule and is guarded by the global authentication and authorization framework. The @Public decorator signals to RolesGuard that the route should be treated as public, allowing immediate response without user context.

```mermaid
sequenceDiagram
participant Client as "External Probe"
participant Controller as "HealthController"
participant Guard as "RolesGuard"
participant Decorator as "@Public()"
Client->>Controller : "GET /health"
Controller->>Decorator : "Check PUBLIC_ROUTE_KEY"
Decorator-->>Controller : "Public route metadata"
Controller->>Guard : "Skip auth checks"
Guard-->>Controller : "Allow public access"
Controller-->>Client : "{ status : 'ok', timestamp : '...' }"
```

**Diagram sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

## Detailed Component Analysis

### HealthController
Responsibilities:
- Define the GET /health route
- Return a simple JSON payload indicating service health
- Leverage @Public() to avoid authentication

Behavior:
- Always responds with status "ok"
- Includes a timestamp in ISO 8601 format
- Does not depend on database connectivity or external services

```mermaid
flowchart TD
Start(["GET /health"]) --> DecoratorCheck["@Public() metadata check"]
DecoratorCheck --> GuardDecision{"Public route?"}
GuardDecision --> |Yes| BuildPayload["Build payload { status, timestamp }"]
GuardDecision --> |No| AuthGate["Require authentication"]
AuthGate --> EndError["Reject request"]
BuildPayload --> Respond["Return JSON response"]
Respond --> EndOk(["End"])
EndError --> EndOk
```

**Diagram sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

### HealthModule
Responsibilities:
- Register HealthController as a NestJS controller
- Provide the health endpoint within the application

Integration:
- Imported by AppModule to participate in application bootstrap

**Section sources**
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

### Authentication and Authorization Integration
- @Public() sets route metadata indicating public access
- RolesGuard reads the metadata and allows the request to proceed without authentication
- This pattern enables health checks to be accessible to load balancers and orchestrators without requiring credentials

**Section sources**
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

### Monitoring Integration Patterns
While the health endpoint itself is intentionally minimal, it supports common monitoring patterns:
- Load balancer health probes: Use GET /health to determine backend instance health
- Container orchestration: Configure readiness/liveness probes against GET /health
- Alerting: Trigger alerts if the endpoint becomes unavailable or returns non-OK status

Note: The current implementation returns a fixed "ok" status. Advanced health indicators (e.g., database connectivity, cache health) are not implemented in this repository and would require extending the endpoint.

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

### System Status Reporting and Uptime Metrics
The current implementation provides:
- Basic system status: "ok"
- Timestamp: ISO 8601-formatted server time

Uptime metrics are not computed by the health endpoint itself. They can be derived externally by:
- Tracking response counts and error rates over time
- Using the timestamp to estimate service runtime
- Aggregating health probe results across instances

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

### Availability Checks
The endpoint is designed for availability checks:
- Public access: No authentication required
- Minimal processing: Fast response suitable for frequent probing
- Stable response format: Consistent JSON structure for parsing

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

### Example Health Check Implementations
- Load balancer health probe: Configure target group or ingress to call GET /health at regular intervals
- Kubernetes readiness/liveness probes: Point to GET /health for pod health verification
- Monitoring dashboard: Poll GET /health and visualize success rate and response latency
- Alerting: Fire alerts if the endpoint returns errors or exceeds timeout thresholds

Note: These are implementation patterns commonly used with the endpoint; the repository provides the endpoint but does not include specific monitoring or alerting configurations.

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)

## Dependency Analysis
The health endpoint has minimal dependencies and low coupling:
- Depends on NestJS decorators (@Controller, @Get)
- Uses @Public() from @ivs/auth-core to bypass authentication
- Registered via HealthModule and imported by AppModule

```mermaid
graph LR
AppModule["AppModule"] --> HealthModule["HealthModule"]
HealthModule --> HealthController["HealthController"]
HealthController --> PublicDecorator["@Public()"]
PublicDecorator --> RolesGuard["RolesGuard"]
```

**Diagram sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

**Section sources**
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)
- [health.module.ts:1-8](file://apps/api/src/modules/health/health.module.ts#L1-L8)
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)

## Performance Considerations
- The endpoint performs no database queries or external service calls, ensuring low latency
- JSON payload is small, minimizing bandwidth usage
- Suitable for high-frequency probing without impacting application performance

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Authentication errors on /health: Verify that @Public() is applied and RolesGuard respects the public route metadata
- Endpoint not reachable: Confirm HealthModule is imported by AppModule
- Unexpected 403 responses: Ensure the route is decorated with @Public() and not protected by role guards unintentionally

Operational checks:
- Confirm GET /health returns status "ok" and a valid timestamp
- Validate that the endpoint responds under load without timeouts
- Monitor response times to detect potential performance regressions

**Section sources**
- [health.controller.ts:1-12](file://apps/api/src/modules/health/health.controller.ts#L1-L12)
- [decorators.ts:1-13](file://packages/auth-core/src/decorators.ts#L1-L13)
- [roles.guard.ts:1-48](file://packages/auth-core/src/roles.guard.ts#L1-L48)
- [app.module.ts:1-44](file://apps/api/src/app.module.ts#L1-L44)

## Conclusion
The GET /health endpoint provides a lightweight, public health check suitable for load balancer probes and container orchestration. Its minimal implementation ensures fast responses and broad compatibility. While the current implementation offers basic status and timestamp information, organizations can integrate it with monitoring dashboards and alerting systems to track availability and respond to incidents effectively.