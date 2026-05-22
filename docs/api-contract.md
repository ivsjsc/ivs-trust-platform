# API Contract

## Public Verify

`GET /v1/verify/:code`

`code` is the full signed QR token:

`ivs1.<payload>.<signature>`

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
- `SUSPECT`: QR exists but needs additional review, is locked, or was recalled.
- `INVALID`: token format/signature is invalid, QR is unknown, product hash mismatches, or QR is not active.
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
- IP address
- user agent
- optional GPS only when consent headers are present
- optional authenticated user id from server-side auth context

Client-supplied identity headers are not trusted as user identity.
