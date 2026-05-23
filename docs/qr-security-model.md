# QR Security Model

## Goals

- Do not embed sensitive internal data in QR payloads.
- Verify QR authenticity server-side before returning any product or seller summary.
- Support HMAC key rotation with `kid`.
- Avoid storing HMAC secrets in the database.

## QR Payload Format

QR payloads are versioned and signed server-side. The current token representation used internally is:

`ivs1.<base64url canonical payload>.<base64url hmac signature>`

Payload version `1` contains:

- `version`
- `kid`
- `publicCode`
- `productHash`
- `issuedAt`

The public verify API accepts `publicCode`. The server loads the QR record, reconstructs the versioned payload from server-side fields, and verifies the stored signature. The public QR does not need to expose the signature or product hash.

The payload does not contain raw product internals, seller secrets, user data, or private operational metadata.

## HMAC

- Algorithm: `HMAC-SHA256`
- Key map env: `QR_HMAC_KEYS`
- Active key env: `QR_HMAC_ACTIVE_KID`
- Algorithm env: `QR_HMAC_ALGORITHM=HMAC-SHA256`

`QR_HMAC_KEYS` is a JSON object so new keys can be added while old keys remain available for verification.

## Product Hash

Product hash is deterministic SHA-256 over canonical JSON containing:

- `productId`
- `skuId`
- `batchId`
- `serialNo`
- `sellerId`
- `createdTimestamp`

Changing any included field changes the hash.

## Verification

Public verification does not trust client data. It:

1. Applies rate limiting.
2. Looks up server-side QR state by `publicCode`.
3. Reconstructs the versioned QR payload from server-side fields.
4. Verifies HMAC signature with the stored `kid`.
5. Compares signed `productHash` to the stored server-side hash.
6. Applies lifecycle rules and returns only safe public response fields.
7. Writes a scan log for every request.
8. Runs the scan-frequency anti-clone rule.

## Anti-Clone Foundation

The first rule is scan-frequency based:

- Increment Redis counter `qrscan:{publicCode}:{windowStart}` with atomic `INCR`.
- Use `ANTI_CLONE_WINDOW_SECONDS` and `ANTI_CLONE_MAX_SCANS_PER_WINDOW`.
- If the count exceeds the threshold, acquire `qrscan:suspect-lock:{qrCodeId}:{windowStart}` with `SET NX EX`.
- Only the process that acquires the lock may mark the QR as `SUSPECT`.
- Do not automatically `VOID`.
- Append one `scan_risk_event` using dedupe key `SCAN_FREQUENCY:{qrCodeId}:{windowStart}`.
- Append an audit log for the QR status change.
- If Redis is unavailable, continue public verification and skip automatic suspect marking. Do not use local process memory as a fallback for anti-clone decisions.

Scan logs store hashed IP and hashed device fingerprint. Raw IP is optional and is not stored by the current request path.

## Public Response Safety

Public API returns only:

- `result`
- `productSummary`
- `sellerSummary`
- `warningMessage`
- `supportAction`

It must not return signatures, HMAC key ids, product hash, internal database IDs, raw audit data, KYC data, internal status flags, or database records. Product and seller summaries contain only public display fields such as product name, brand, SKU code, batch code, public reference, seller display name, and verified status.

## Print Export Safety

Admin print exports are generated from server-side QR records and must include only fields needed for printing and reconciliation. Export and compliance responses must not expose:

- `qrToken`
- `signature`
- `hmacKid`
- `productHash`
- HMAC secrets

Phase 3 foundation uses a mock export generator that returns storage metadata, checksum, and file size only. Real PDF, PNG, SVG, CSV, and JSON generation must preserve the same secret-exclusion rule.
