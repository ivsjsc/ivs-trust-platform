# QR Security Model

<cite>
**Referenced Files in This Document**
- [qr-security-model.md](file://docs/qr-security-model.md)
- [qr-core.service.ts](file://packages/qr-core/src/qr-core.service.ts)
- [hmac.ts](file://packages/qr-core/src/hmac.ts)
- [product-hash.ts](file://packages/qr-core/src/product-hash.ts)
- [repositories.ts](file://packages/qr-core/src/repositories.ts)
- [prisma-qr.repository.ts](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts)
- [qr-core.module.ts](file://apps/api/src/modules/qr-core/qr-core.module.ts)
- [verify.controller.ts](file://apps/api/src/modules/qr-core/verify.controller.ts)
- [qr-core.tokens.ts](file://apps/api/src/modules/qr-core/qr-core.tokens.ts)
- [admin-qr-batch.e2e-spec.ts](file://apps/api/test/admin-qr-batch.e2e-spec.ts)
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
This document describes the QR security model implemented in the platform. It focuses on the HMAC-based QR verification system, including payload format, signature generation, key management, versioned token structure, canonical payload construction, HMAC-SHA256 usage, key rotation via kid-based mapping, product hash calculation, and the end-to-end verification workflow from public code acceptance to signature validation. It also covers safety and compliance considerations for QR token handling.

## Project Structure
The QR security model spans three main areas:
- Security primitives and payload signing/verification in the qr-core package
- API surface for public verification in the API application module
- Persistence and safety guarantees in repositories and tests

```mermaid
graph TB
subgraph "Security Package (qr-core)"
HMAC["HMAC Signing/Verification<br/>hmac.ts"]
HASH["Product Hash<br/>product-hash.ts"]
SERVICE["QR Core Service<br/>qr-core.service.ts"]
REPO_IF["Repository Interface<br/>repositories.ts"]
end
subgraph "API Application"
MODULE["QR Core Module<br/>qr-core.module.ts"]
CTRL["Verify Controller<br/>verify.controller.ts"]
PRISMA_REPO["Prisma Repository<br/>prisma-qr.repository.ts"]
TOKENS["DI Tokens<br/>qr-core.tokens.ts"]
end
subgraph "Documentation"
DOC["Security Model Doc<br/>qr-security-model.md"]
end
DOC --> HMAC
HMAC --> SERVICE
HASH --> SERVICE
SERVICE --> REPO_IF
REPO_IF --> PRISMA_REPO
MODULE --> SERVICE
MODULE --> HMAC
MODULE --> PRISMA_REPO
CTRL --> SERVICE
CTRL --> MODULE
TOKENS --> MODULE
```

**Diagram sources**
- [qr-core.service.ts:1-518](file://packages/qr-core/src/qr-core.service.ts#L1-L518)
- [hmac.ts:1-210](file://packages/qr-core/src/hmac.ts#L1-L210)
- [product-hash.ts:1-25](file://packages/qr-core/src/product-hash.ts#L1-L25)
- [repositories.ts:1-161](file://packages/qr-core/src/repositories.ts#L1-L161)
- [prisma-qr.repository.ts:1-179](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L1-L179)
- [qr-core.module.ts:1-53](file://apps/api/src/modules/qr-core/qr-core.module.ts#L1-L53)
- [verify.controller.ts:1-89](file://apps/api/src/modules/qr-core/verify.controller.ts#L1-L89)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [qr-security-model.md:1-101](file://docs/qr-security-model.md#L1-L101)

**Section sources**
- [qr-core.module.ts:19-52](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L52)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)
- [qr-security-model.md:1-101](file://docs/qr-security-model.md#L1-L101)

## Core Components
- HMAC Signing and Verification: Implements token encoding/decoding, HMAC-SHA256 computation, and kid-based key selection.
- Product Hash: Deterministic SHA-256 over canonical JSON of product identifiers and timestamps.
- QR Core Service: Orchestrates QR creation, verification, status transitions, and response sanitization.
- Repositories: Abstract persistence layer with both in-memory and Prisma-backed implementations.
- API Module: Provides DI wiring, environment-based key provider, and public verification endpoint.

**Section sources**
- [hmac.ts:8-210](file://packages/qr-core/src/hmac.ts#L8-L210)
- [product-hash.ts:13-24](file://packages/qr-core/src/product-hash.ts#L13-L24)
- [qr-core.service.ts:49-462](file://packages/qr-core/src/qr-core.service.ts#L49-L462)
- [repositories.ts:57-70](file://packages/qr-core/src/repositories.ts#L57-L70)
- [qr-core.module.ts:25-48](file://apps/api/src/modules/qr-core/qr-core.module.ts#L25-L48)

## Architecture Overview
The system enforces server-side verification of QR tokens. The public verify endpoint accepts only the public code, reconstructs the payload from server-side state, verifies the signature using the stored kid, compares the signed product hash against the server-side computed hash, applies lifecycle rules, and returns a sanitized public response.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Controller as "VerifyController"
participant Service as "QrCoreService"
participant Repo as "PrismaQrRepository"
participant KeyProv as "EnvHmacKeyProvider"
Client->>Controller : GET /v1/verify/ : publicCode
Controller->>Service : verifyQrCodeDetailed(publicCode)
Service->>Repo : findByPublicCode(publicCode)
Repo-->>Service : QrCodeRecord
Service->>Service : buildPayloadFromQrCode()
Service->>KeyProv : getSecret(kid)
KeyProv-->>Service : secret
Service->>Service : verifyQrPayloadSignature(payload, signature, keyProvider)
alt Signature valid and hashes match
Service->>Service : apply lifecycle rules
Service-->>Controller : PublicVerifyResponse
else Invalid or mismatch
Service-->>Controller : INVALID response
end
Controller-->>Client : PublicVerifyResponse
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [prisma-qr.repository.ts:102-105](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L102-L105)
- [hmac.ts:123-153](file://packages/qr-core/src/hmac.ts#L123-L153)

## Detailed Component Analysis

### HMAC-Based QR Verification System
- Token format: ivs1.<base64url canonical payload>.<base64url HMAC signature>
- Payload version 1 fields: version, kid, publicCode, productHash, issuedAt
- Algorithm: HMAC-SHA256
- Key management: Environment-based provider supports multiple keys and active kid selection

```mermaid
classDiagram
class HmacKeyProvider {
+getActiveKid() string
+getSecret(kid) string|undefined
+getAlgorithm() string
}
class EnvHmacKeyProvider {
-keys : Record<string,string>
-activeKid : string
-algorithm : string
+getActiveKid() string
+getSecret(kid) string|undefined
+getAlgorithm() string
}
class StaticHmacKeyProvider {
-keys : Record<string,string>
-activeKid : string
-algorithm : string
+getActiveKid() string
+getSecret(kid) string|undefined
+getAlgorithm() string
}
class QrCoreService {
+createQrCode(input) QrCodeRecord
+verifyQrCodeDetailed(publicCode) VerifyQrCodeDetails
}
HmacKeyProvider <|.. EnvHmacKeyProvider
HmacKeyProvider <|.. StaticHmacKeyProvider
QrCoreService --> HmacKeyProvider : "uses"
```

**Diagram sources**
- [hmac.ts:8-88](file://packages/qr-core/src/hmac.ts#L8-L88)
- [qr-core.service.ts:178-225](file://packages/qr-core/src/qr-core.service.ts#L178-L225)

**Section sources**
- [qr-security-model.md:10-36](file://docs/qr-security-model.md#L10-L36)
- [hmac.ts:14-36](file://packages/qr-core/src/hmac.ts#L14-L36)
- [qr-core.module.ts:25-28](file://apps/api/src/modules/qr-core/qr-core.module.ts#L25-L28)

### Versioned Token Structure and Canonical Payload Construction
- Prefix: ivs1
- Payload segment: base64url-encoded canonical JSON of the payload
- Signature segment: base64url-encoded HMAC signature
- Canonicalization: performed via a canonical JSON function to ensure deterministic hashing

```mermaid
flowchart TD
Start(["Build Unsigned Payload"]) --> AddKid["Set kid (use active if absent)"]
AddKid --> BuildV1["Construct V1 payload {version,kid,publicCode,productHash,issuedAt}"]
BuildV1 --> Canonical["Canonical JSON encode payload"]
Canonical --> Sign["Compute HMAC-SHA256 signature"]
Sign --> Encode["Encode payload as base64url"]
Encode --> Join["Join as ivs1.<payload>.<signature>"]
Join --> End(["Return Signed Token"])
```

**Diagram sources**
- [hmac.ts:90-111](file://packages/qr-core/src/hmac.ts#L90-L111)
- [hmac.ts:155-158](file://packages/qr-core/src/hmac.ts#L155-L158)
- [hmac.ts:180-182](file://packages/qr-core/src/hmac.ts#L180-L182)

**Section sources**
- [qr-security-model.md:12-14](file://docs/qr-security-model.md#L12-L14)
- [hmac.ts:155-158](file://packages/qr-core/src/hmac.ts#L155-L158)

### HMAC-SHA256 Algorithm Usage
- Algorithm enforcement: Only HMAC-SHA256 is accepted
- Signature computation: Uses canonical JSON of the payload and the secret mapped by kid
- Verification: Performs constant-time comparison and validates payload version and kid presence

```mermaid
flowchart TD
Decode["Decode Token"] --> CheckPrefix{"Prefix valid?"}
CheckPrefix --> |No| Error["Return invalid"]
CheckPrefix --> |Yes| Parse["Parse payload JSON from base64url"]
Parse --> Validate["Validate required fields"]
Validate --> |Missing| Error
Validate --> Compute["Recompute HMAC-SHA256"]
Compute --> Compare{"Constant-time compare equal?"}
Compare --> |No| Error
Compare --> Ok["Return valid with payload"]
```

**Diagram sources**
- [hmac.ts:160-178](file://packages/qr-core/src/hmac.ts#L160-L178)
- [hmac.ts:123-153](file://packages/qr-core/src/hmac.ts#L123-L153)

**Section sources**
- [qr-security-model.md:30-33](file://docs/qr-security-model.md#L30-L33)
- [hmac.ts:206-210](file://packages/qr-core/src/hmac.ts#L206-L210)

### Key Rotation Mechanism and Environment Configuration
- Keys: Managed as a JSON object in an environment variable
- Active key: Selected via a dedicated environment variable
- Algorithm: Enforced via environment variable
- Rotation: New keys can be added while old keys remain available for verification

```mermaid
classDiagram
class EnvHmacKeyProvider {
-keys : Record<string,string>
-activeKid : string
-algorithm : string
+constructor(env)
+getActiveKid() string
+getSecret(kid) string|undefined
+getAlgorithm() string
}
EnvHmacKeyProvider : "QR_HMAC_KEYS"
EnvHmacKeyProvider : "QR_HMAC_ACTIVE_KID"
EnvHmacKeyProvider : "QR_HMAC_ALGORITHM"
```

**Diagram sources**
- [hmac.ts:58-88](file://packages/qr-core/src/hmac.ts#L58-L88)

**Section sources**
- [qr-security-model.md:31-35](file://docs/qr-security-model.md#L31-L35)
- [hmac.ts:63-75](file://packages/qr-core/src/hmac.ts#L63-L75)

### Product Hash Calculation Using SHA-256
- Deterministic hash over canonical JSON of product identifiers and timestamps
- Fields included: productId, skuId, batchId, serialNo, sellerId, createdTimestamp
- Any change in included fields alters the hash

```mermaid
flowchart TD
Input["ProductHashInput {productId, skuId, batchId, serialNo, sellerId, createdTimestamp}"] --> Canonical["Canonical JSON encode fields"]
Canonical --> Timestamp["Normalize createdTimestamp to ISO timestamp"]
Timestamp --> Hash["SHA-256 over canonical payload"]
Hash --> Hex["Hex digest"]
Hex --> Output["productHash"]
```

**Diagram sources**
- [product-hash.ts:13-24](file://packages/qr-core/src/product-hash.ts#L13-L24)

**Section sources**
- [qr-security-model.md:39-48](file://docs/qr-security-model.md#L39-L48)
- [product-hash.ts:13-24](file://packages/qr-core/src/product-hash.ts#L13-L24)

### Verification Workflow: From Public Code Acceptance to Signature Validation
- Accept only publicCode from the client
- Load QR record from persistent storage
- Reconstruct the versioned payload from server-side fields
- Verify HMAC signature using the stored kid
- Compare signed productHash with server-side computed productHash
- Apply lifecycle rules and return sanitized public response
- Write scan logs and enforce anti-clone checks

```mermaid
sequenceDiagram
participant Client as "Client"
participant Controller as "VerifyController"
participant Service as "QrCoreService"
participant Repo as "PrismaQrRepository"
participant AntiClone as "AntiCloneScanCounterService"
Client->>Controller : GET /v1/verify/ : publicCode
Controller->>Service : verifyQrCodeDetailed(publicCode)
Service->>Repo : findByPublicCode(publicCode)
Repo-->>Service : QrCodeRecord
Service->>Service : verifyQrPayloadSignature(...)
alt Valid signature and hashes match
Service->>Service : check expiration and status
opt Frequency eligible
Controller->>AntiClone : recordScan(...)
AntiClone-->>Controller : exceeded/lockAcquired
opt exceeded && lockAcquired
Controller->>Service : markSuspect(...)
end
end
Controller-->>Client : PublicVerifyResponse
else Invalid
Controller-->>Client : INVALID response
end
```

**Diagram sources**
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)
- [prisma-qr.repository.ts:102-105](file://apps/api/src/modules/qr-core/prisma-qr.repository.ts#L102-L105)

**Section sources**
- [qr-security-model.md:50-62](file://docs/qr-security-model.md#L50-L62)
- [verify.controller.ts:22-83](file://apps/api/src/modules/qr-core/verify.controller.ts#L22-L83)
- [qr-core.service.ts:263-343](file://packages/qr-core/src/qr-core.service.ts#L263-L343)

### Public Response Safety and Compliance
- Public API returns only result, productSummary, sellerSummary, warningMessage, supportAction
- Strictly excludes signatures, HMAC key ids, product hash, internal IDs, raw audit data, and sensitive fields
- Admin print exports and compliance responses must exclude QR secrets and tokens

```mermaid
flowchart TD
Start(["Assemble PublicVerifyResponse"]) --> CheckStatus{"QR Status"}
CheckStatus --> |SUSPECT/LOCKED/RECALLED| Suspect["Return SUSPECT with summaries"]
CheckStatus --> |VOIDED| Voided["Return VOIDED"]
CheckStatus --> |EXPIRED| Expired["Return EXPIRED with summaries"]
CheckStatus --> |ACTIVATED/GENUINE| Genuine["Return GENUINE with summaries"]
CheckStatus --> |Other| Invalid["Return INVALID"]
```

**Diagram sources**
- [qr-core.service.ts:384-424](file://packages/qr-core/src/qr-core.service.ts#L384-L424)

**Section sources**
- [qr-security-model.md:78-88](file://docs/qr-security-model.md#L78-L88)
- [qr-security-model.md:90-101](file://docs/qr-security-model.md#L90-L101)
- [admin-qr-batch.e2e-spec.ts:112-134](file://apps/api/test/admin-qr-batch.e2e-spec.ts#L112-L134)

## Dependency Analysis
The QR core module wires the HMAC key provider, repository, audit logger, and QR core service. The verify controller depends on the QR core service and anti-clone services.

```mermaid
graph LR
EnvProv["EnvHmacKeyProvider"] --> Service["QrCoreService"]
PrismaRepo["PrismaQrRepository"] --> Service
AuditLogger["PrismaAuditLogger"] --> Service
Service --> VerifyCtrl["VerifyController"]
VerifyCtrl --> AntiClone["AntiCloneScanCounterService"]
```

**Diagram sources**
- [qr-core.module.ts:25-48](file://apps/api/src/modules/qr-core/qr-core.module.ts#L25-L48)
- [verify.controller.ts:16-20](file://apps/api/src/modules/qr-core/verify.controller.ts#L16-L20)

**Section sources**
- [qr-core.module.ts:19-52](file://apps/api/src/modules/qr-core/qr-core.module.ts#L19-L52)
- [qr-core.tokens.ts:1-5](file://apps/api/src/modules/qr-core/qr-core.tokens.ts#L1-L5)

## Performance Considerations
- HMAC-SHA256 is computationally efficient and well-suited for high-throughput verification.
- Canonical JSON ensures deterministic hashing without expensive sorting operations.
- Repository reads are single-key lookups by publicCode; ensure indexing for optimal performance.
- Anti-clone counters use atomic Redis operations to minimize contention.

## Troubleshooting Guide
Common issues and resolutions:
- Unknown HMAC key id: Ensure the kid exists in the key map and matches the stored value.
- Unsupported QR payload version: Verify the payload version matches the expected version.
- Invalid QR signature: Confirm the payload fields and signature were not altered; recheck canonicalization.
- Missing required fields in payload: Validate that kid, publicCode, productHash, and issuedAt are present.
- Key rotation errors: Confirm the active kid is set and present in the key map.

**Section sources**
- [hmac.ts:131-152](file://packages/qr-core/src/hmac.ts#L131-L152)
- [hmac.ts:163-177](file://packages/qr-core/src/hmac.ts#L163-L177)
- [hmac.ts:68-75](file://packages/qr-core/src/hmac.ts#L68-L75)

## Conclusion
The QR security model employs a robust HMAC-SHA256-based verification system with versioned tokens, deterministic product hashing, and environment-managed key rotation. By reconstructing the payload server-side and validating signatures with stored keys, the system ensures authenticity and integrity. Strict public response safety and compliance rules prevent exposure of secrets, while lifecycle and anti-clone mechanisms mitigate fraud risks.