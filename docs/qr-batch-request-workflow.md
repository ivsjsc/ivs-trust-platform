# QR Batch Request Workflow

## Goal

QRVerified must not allow sellers to generate QR codes directly. Sellers can only request QR batches after KYC and product moderation are complete. Admin/system approval creates QR batches through QR Core.

## Gating Rule

A seller QR batch request is allowed only when all conditions are true:

- Seller latest KYC case is `APPROVED`.
- Product belongs to the seller.
- Product status is `APPROVED`.
- Product batch belongs to the product and is active.
- If the batch uses serials, requested serials exist, are active, and match the requested quantity.

Blocked response:

```json
{
  "allowed": false,
  "reasons": ["SELLER_KYC_NOT_APPROVED", "PRODUCT_NOT_APPROVED"]
}
```

Allowed response:

```json
{
  "allowed": true,
  "qrBatchRequestId": "request-id",
  "status": "PENDING_ADMIN_APPROVAL"
}
```

## Approval Flow

```mermaid
flowchart LR
  A["Seller requests QR batch"] --> B["System checks gating rule"]
  B --> C["PENDING_ADMIN_APPROVAL"]
  C --> D["Admin approve"]
  D --> E["QR Core create batch"]
  E --> F["QR Core generate QR codes"]
  F --> G["Audit log"]
  C --> H["Admin reject"]
  H --> G
```

## Audit Requirements

The following actions write audit logs:

- Request QR batch
- Block QR batch request
- Reject QR batch request
- Approve QR batch request
- QR batch created from approved request

## Mock And Future Integrations

Phase 2 does not integrate real banking, PSP, logistics, AI, identity, or blockchain providers. QR Core still uses the mock blockchain anchoring adapter from Phase 1.1. Future integrations must be added behind adapters and must not allow seller-side direct QR generation.
