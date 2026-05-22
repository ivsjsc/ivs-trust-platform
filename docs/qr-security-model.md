# QR Security Model

## Goals

- Do not embed sensitive internal data in QR payloads.
- Verify QR authenticity server-side before returning any product or seller summary.
- Support HMAC key rotation with `kid`.
- Avoid storing HMAC secrets in the database.

## QR Token Format

QR tokens use:

`ivs1.<base64url canonical payload>.<base64url hmac signature>`

Payload version `1` contains:

- `version`
- `kid`
- `publicCode`
- `productHash`
- `issuedAt`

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

1. Decodes token format.
2. Verifies HMAC signature with the `kid` from payload.
3. Looks up server-side QR state by `publicCode`.
4. Compares payload `productHash` to the stored server-side hash.
5. Applies lifecycle rules and returns only safe public response fields.
6. Writes a scan log for every request.

## Public Response Safety

Public API returns only:

- `result`
- `productSummary`
- `sellerSummary`
- `warningMessage`
- `supportAction`

It must not return signatures, HMAC key ids, product hash, internal IDs beyond public summaries, raw audit data, or database records.
