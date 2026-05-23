# Admin Compliance APIs

Admin compliance APIs are guarded by the existing `AdminGuard` placeholder and must be replaced with production RBAC before public deployment.

## Required Endpoints

- `GET /v1/admin/compliance/qr-batches/:id/trace`
- `GET /v1/admin/compliance/print-jobs/:id/audit`
- `GET /v1/admin/compliance/qr-codes/:publicCode/trace`
- `GET /v1/admin/compliance/sellers/:sellerId/qr-summary`
- `GET /v1/admin/compliance/products/:productId/qr-summary`

## Response Safety

Compliance responses may include operational identifiers, lifecycle states, timestamps, safe product/seller references, and audit metadata.

Compliance responses must not include:

- `qrToken`
- `signature`
- `hmacKid`
- `productHash`
- HMAC secrets
- raw KYC provider payloads
- private payment, banking, or logistics provider payloads

## Foundation Scope

The Phase 3 foundation prepares the schema and contracts. Full trace aggregation can be implemented incrementally behind these endpoints using existing `AuditLog`, `QrStatusLog`, `QrBatch`, `QrCode`, `PrintJob`, `PrintJobItem`, and `PrintExportFile` records.
