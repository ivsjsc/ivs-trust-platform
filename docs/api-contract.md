# API Contract

## Public Verify

`GET /v1/verify/:publicCode`

`publicCode` is the non-sensitive public QR identifier. The server verifies the QR signature using server-side `payload_version`, `hmac_kid`, `product_hash`, `signature`, and `created_at` fields.

### Response

```json
{
  "result": "GENUINE",
  "productSummary": {
    "productId": "product_1",
    "skuId": "sku_1",
    "batchId": "batch_1",
    "serialNo": "serial_1",
    "name": "Example product",
    "skuCode": "SKU-1"
  },
  "sellerSummary": {
    "sellerId": "seller_1",
    "displayName": "Example seller",
    "verified": true
  }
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

If a QR is scanned more than the configured threshold in a short window, the endpoint marks it `SUSPECT`, writes a `scan_risk_event`, and returns a `SUSPECT` response. It never voids a QR automatically.
