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

- Count scans for the same `publicCode` within `SCAN_FREQUENCY_WINDOW_SECONDS`.
- If the count exceeds `SCAN_FREQUENCY_MAX_SCANS`, mark the QR as `SUSPECT`.
- Do not automatically `VOID`.
- Append a `scan_risk_event`.
- Append an audit log for the QR status change.

Scan logs store hashed IP and hashed device fingerprint. Raw IP is optional and is not stored by the current request path.

## Public Response Safety

Public API returns only:

- `result`
- `productSummary`
- `sellerSummary`
- `warningMessage`
- `supportAction`

It must not return signatures, HMAC key ids, product hash, internal IDs beyond public summaries, raw audit data, or database records.
