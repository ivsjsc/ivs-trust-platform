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
