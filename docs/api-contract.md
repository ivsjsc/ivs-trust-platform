# API Contract

## Public Verify

`GET /v1/verify/:publicCode`

`publicCode` is the non-sensitive public QR identifier. The server verifies the QR signature using server-side `payload_version`, `hmac_kid`, `product_hash`, `signature`, and `created_at` fields.

### Response

```json
{
  "result": "GENUINE",
  "productSummary": {
    "name": "Example product",
    "brand": "Example brand",
    "batchCode": "BATCH-1",
    "skuCode": "SKU-1"
  },
  "sellerSummary": {
    "displayName": "Example seller",
    "verified": true
  },
  "warningMessage": null,
  "supportAction": null
}
```

### Result Values

- `GENUINE`: signature, product hash, and server-side status are valid.
- `SUSPECT`: QR exists but needs additional review, is locked, was recalled, or exceeded scan-frequency thresholds.
- `INVALID`: public code is unknown, signature is invalid, product hash mismatches, or QR is not active.
- `VOIDED`: QR was voided.
- `EXPIRED`: QR expired.

### Abnormal Response

```json
{
  "result": "SUSPECT",
  "warningMessage": "QR code requires additional review.",
  "supportAction": "Open a support case and retain purchase evidence."
}
```

### Privacy

Each verification writes a scan log with:

- timestamp
- IP hash
- device fingerprint hash
- user agent
- scan result
- QR status at scan time
- optional GPS only when consent headers are present
- optional authenticated user id from server-side auth context

Client-supplied identity headers are not trusted as user identity.

### Anti-Clone Behavior

If a QR is scanned more than the configured threshold in a short window, Redis atomic counters and a `SET NX EX` lock ensure only one process marks it `SUSPECT`. The endpoint writes one deduped `scan_risk_event` for the QR/window and returns a `SUSPECT` response. It never voids a QR automatically. If Redis is unavailable, verification still returns the current QR status and skips automatic suspect marking.

## Admin QR Batch API

All admin QR batch endpoints require the admin guard placeholder. The development placeholder accepts `x-admin-role: admin`; production must replace this with the real RBAC guard.

- `POST /v1/admin/qr-batches`
- `POST /v1/admin/qr-batches/:id/generate`
- `POST /v1/admin/qr-batches/:id/pending-print`
- `POST /v1/admin/qr-batches/:id/printed`
- `POST /v1/admin/qr-batches/:id/activate`
- `POST /v1/admin/qr-batches/:id/lock`
- `POST /v1/admin/qr-batches/:id/void`
- `GET /v1/admin/qr-batches/:id`
- `GET /v1/admin/qr-codes/:publicCode`

Admin responses do not include QR token, signature, product hash, or HMAC key id. Batch and QR lifecycle operations call QR Core service and append audit logs.

## Seller KYC API

- `POST /v1/sellers/register`
- `GET /v1/sellers/me`
- `PATCH /v1/sellers/me/profile`
- `POST /v1/sellers/me/kyc/submit`
- `GET /v1/sellers/me/kyc`
- `POST /v1/sellers/me/kyc/vnpt/session`
- `GET /v1/sellers/me/kyc/status`
- `POST /v1/admin/seller-kyc/:caseId/approve`
- `POST /v1/admin/seller-kyc/:caseId/reject`
- `POST /v1/admin/seller-kyc/:caseId/request-more-info`
- `POST /v1/admin/seller-kyc/:caseId/suspend`
- `GET /v1/admin/seller-kyc/sellers/:sellerId`

KYC uses document metadata only. When `VNPT_EKYC_ENABLED=false`, the backend uses `MockEKycProvider` for the legacy submit flow. When `VNPT_EKYC_ENABLED=true`, `POST /v1/sellers/me/kyc/vnpt/session` creates an IVS internal orchestration record for Seller Center.

The uploaded official VNPT API document defines server-side API endpoints under `https://api.idg.vnpt.vn`; it does not define `/auth/token`, `/sessions`, SDK-Web redirect URLs, or webhook callbacks. Until a VNPT SDK-Web session document is implemented, Seller Center must treat `sdkAvailable=false` as “no redirect URL available” and should not expect `sdkUrl`, `redirectUrl`, or `sessionUrl`.

VNPT auth config:

- `VNPT_EKYC_API_BASE_URL=https://api.idg.vnpt.vn`
- `VNPT_EKYC_ACCESS_TOKEN`, `VNPT_EKYC_TOKEN_ID`, and `VNPT_EKYC_TOKEN_KEY` are configured server-side and sent to official VNPT API endpoints as:
  - `Authorization: Bearer <VNPT_EKYC_ACCESS_TOKEN>`
  - `Token-id: <VNPT_EKYC_TOKEN_ID>`
  - `Token-key: <VNPT_EKYC_TOKEN_KEY>`
- `VNPT_EKYC_PUBLIC_KEY_CA`, Token id, Token key, access token, and webhook secret are server-side only.

Official VNPT API endpoints currently recognized by the provider:

- `POST /file-service/v1/addFile`
- `POST /ai/v1/classify/id`
- `POST /ai/v1/card/liveness`
- `POST /ai/v1/ocr/id/front`
- `POST /ai/v1/ocr/id/back`
- `POST /ai/v1/ocr/id`
- `POST /ai/v1/face/compare`
- `POST /ai/v1/face/liveness`
- `POST /ai/v1/face/mask`
- `POST /face-service/face/add`
- `POST /face-service/face/verify`
- `POST /face-service/face/search`
- `POST /face-service/face/search-k`

VNPT orchestration response:

```json
{
  "provider": "vnpt",
  "sessionId": "ivs-vnpt-orchestration-case-id",
  "sdkAvailable": false,
  "unavailableReason": "VNPT uploaded API document defines server-side image/OCR/face endpoints, not SDK-Web /sessions or redirect URL.",
  "status": "AUTO_CHECKING"
}
```

Seller KYC status response:

```json
{
  "sellerId": "seller-id",
  "status": "AUTO_CHECKING",
  "submittedAt": "2026-06-05T09:00:00.000Z",
  "reviewedAt": null,
  "provider": "vnpt",
  "providerStatus": "PENDING",
  "sessionStatus": "SDK_WEB_UNAVAILABLE",
  "sdkAvailable": false,
  "unavailableReason": "VNPT uploaded API document defines server-side image/OCR/face endpoints, not SDK-Web /sessions or redirect URL.",
  "lastTechnicalErrorAt": null,
  "needMoreInfoReason": null
}
```

Seller-facing KYC responses must not include VNPT Token id, Token key, access token, Public key CA, webhook secret, raw provider response, document storage keys, checksums, `providerReference`, or `riskScore`. A seller can only read KYC for their own seller profile. OWNER/ADMIN can read a seller KYC profile via `GET /v1/admin/seller-kyc/sellers/:sellerId`.

## VNPT eKYC Webhook

- `POST /v1/webhooks/vnpt/ekyc`

This route is an IVS internal/testing placeholder. The uploaded VNPT API document does not define webhook callbacks. If a future VNPT callback document is approved, the route requires an HMAC-SHA256 signature in `x-vnpt-signature` or `x-signature` using `VNPT_EKYC_WEBHOOK_SECRET`. The backend stores an idempotency record in `webhook_events` and updates `seller_kyc_cases.metadata.vnpt` with redacted provider status.

Provider result mapping:

- `VERIFIED` moves an `AUTO_CHECKING` case to `MANUAL_REVIEW`; admin approval is still required.
- `REJECTED` moves an `AUTO_CHECKING` case to `REJECTED`.
- `NEED_MORE_INFO` moves the case to `NEED_MORE_INFO`.
- `PENDING` and `TECHNICAL_ERROR` do not approve or reject the seller; they update provider metadata only.

## Product And Moderation API

- `POST /v1/products`
- `GET /v1/products/:id`
- `PATCH /v1/products/:id`
- `POST /v1/products/:id/submit`
- `POST /v1/products/:id/skus`
- `POST /v1/products/:id/batches`
- `POST /v1/products/:id/documents`
- `GET /v1/sellers/me/products`
- `GET /v1/admin/moderation/cases`
- `GET /v1/admin/moderation/cases/:id`
- `POST /v1/admin/moderation/cases/:id/ai-screen`
- `POST /v1/admin/moderation/cases/:id/moderator-approve`
- `POST /v1/admin/moderation/cases/:id/moderator-reject`
- `POST /v1/admin/moderation/cases/:id/expert-approve`
- `POST /v1/admin/moderation/cases/:id/expert-reject`
- `POST /v1/admin/moderation/cases/:id/request-more-info`

Moderator approval is accepted only after AI screening. Expert approval is accepted only after moderator approval. Product becomes `APPROVED` only after expert approval.

## QR Batch Request API

- `POST /v1/sellers/me/products/:productId/qr-batches/request`
- `GET /v1/admin/qr-batch-requests`
- `GET /v1/admin/qr-batch-requests/:id`
- `POST /v1/admin/qr-batch-requests/:id/approve`
- `POST /v1/admin/qr-batch-requests/:id/reject`

Blocked request response:

```json
{
  "allowed": false,
  "reasons": ["SELLER_KYC_NOT_APPROVED", "PRODUCT_NOT_APPROVED"]
}
```

Allowed request response:

```json
{
  "allowed": true,
  "qrBatchRequestId": "request-id",
  "status": "PENDING_ADMIN_APPROVAL"
}
```

## Phase 3 QR Printing Admin API

List endpoints use pagination with `page`, `limit`, `total`, and `items`. Implementations should use a safe default limit and a max-limit guard.

Print templates:

- `POST /v1/admin/print-templates`
- `GET /v1/admin/print-templates`
- `GET /v1/admin/print-templates/:id`
- `PATCH /v1/admin/print-templates/:id`
- `POST /v1/admin/print-templates/:id/archive`

Printer devices:

- `POST /v1/admin/printer-devices`
- `GET /v1/admin/printer-devices`
- `GET /v1/admin/printer-devices/:id`
- `PATCH /v1/admin/printer-devices/:id`
- `POST /v1/admin/printer-devices/:id/revoke`

Print jobs:

- `POST /v1/admin/print-jobs`
- `GET /v1/admin/print-jobs`
- `GET /v1/admin/print-jobs/:id`
- `POST /v1/admin/print-jobs/:id/submit`
- `POST /v1/admin/print-jobs/:id/approve`
- `POST /v1/admin/print-jobs/:id/export`
- `POST /v1/admin/print-jobs/:id/mark-printing`
- `POST /v1/admin/print-jobs/:id/mark-printed`
- `POST /v1/admin/print-jobs/:id/activate`
- `POST /v1/admin/print-jobs/:id/fail`
- `POST /v1/admin/print-jobs/:id/cancel`
- `POST /v1/admin/print-jobs/:id/void`

Admin compliance:

- `GET /v1/admin/compliance/qr-batches/:id/trace`
- `GET /v1/admin/compliance/print-jobs/:id/audit`
- `GET /v1/admin/compliance/qr-codes/:publicCode/trace`
- `GET /v1/admin/compliance/sellers/:sellerId/qr-summary`
- `GET /v1/admin/compliance/products/:productId/qr-summary`

Printing and compliance responses must not expose `qrToken`, `signature`, `hmacKid`, or `productHash`.
