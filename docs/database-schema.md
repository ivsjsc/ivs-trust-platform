# Database Schema

The initial Prisma schema is in `prisma/schema.prisma` and targets PostgreSQL.

## Migration Policy

Development uses:

```bash
npm run prisma:migrate:dev
```

Production uses:

```bash
npm run prisma:migrate:deploy
```

`prisma db push` is not part of the production path.

## Identity And Access

- `users`
- `roles`
- `permissions`
- `user_roles`
- `sessions`

## Seller And KYC

- `sellers`
- `seller_profiles`
- `seller_kyc_cases`
- `seller_kyc_decisions`
- `seller_documents`

KYC status lifecycle:

`DRAFT -> SUBMITTED -> AUTO_CHECKING -> MANUAL_REVIEW -> APPROVED`

Additional states are `NEED_MORE_INFO`, `REJECTED`, `SUSPENDED`, and `EXPIRED`. KYC decisions are append-style review records; sensitive provider responses must be redacted before storage.

## Product

- `products`
- `product_skus`
- `product_batches`
- `product_serials`
- `product_documents`
- `product_images`

Product status lifecycle:

`DRAFT -> SUBMITTED -> AI_REVIEWING -> MODERATOR_REVIEWING -> EXPERT_REVIEWING -> APPROVED`

Additional states are `REJECTED`, `NEED_MORE_INFO`, `LOCKED`, and `ARCHIVED`. Approved product fields that affect QR product hashes require a future revision/version path before mutation.

## Moderation

- `moderation_cases`
- `moderation_steps`
- `moderation_decisions`
- `moderation_comments`

Moderation status lifecycle:

`SELLER_SUBMIT -> AI_SCREENING -> MODERATOR_REVIEW -> EXPERT_REVIEW -> APPROVED_FOR_QR -> QR_ALLOWED`

Reject and need-more-info paths end or pause the workflow before QR issuance.

## QRVerified

- `qr_batches`
- `qr_batch_requests`
- `qr_codes`
- `qr_status_logs`
- `qr_print_jobs`
- `print_templates`
- `printer_devices`
- `print_job_items`
- `print_export_files`

`qr_codes` stores HMAC metadata such as `payload_version`, `hmac_kid`, and `signature`, but never stores HMAC secrets.

`public_code` and `serial_no` are unique. QR status values match the QR Core lifecycle:

`CREATED -> PENDING_PRINT -> PRINTED -> ACTIVATED -> GENUINE`

Risk and terminal states include `SUSPECT`, `INVALID`, `VOIDED`, `EXPIRED`, `LOCKED`, and `RECALLED`.

`qr_batch_requests` stores seller QR issuance requests. Admin approval creates the QR batch and generated QR codes through QR Core. Sellers cannot generate QR directly.

Phase 3 promotes `qr_print_jobs` to the official `PrintJob` domain while preserving the existing table through Prisma mapping. Print job lifecycle states are:

`DRAFT -> SUBMITTED -> APPROVED -> EXPORTING -> EXPORTED -> PRINTING -> PRINTED -> ACTIVATION_PENDING -> ACTIVATED`

Exception states are `FAILED`, `CANCELLED`, and `VOIDED`. `print_job_items` links print jobs to QR codes, and `print_export_files` stores mock or future export artifact metadata. Export files store storage metadata only; real PDF, PNG, SVG, CSV, or JSON rendering is outside the foundation scope.

## Scanning And Risk

- `scan_logs`
- `scan_devices`
- `scan_locations`
- `scan_risk_events`
- `fraud_events`
- `fraud_rules`
- `fraud_cases`

Scan logs store only fields needed for verification auditability: timestamp, indexed IP hash, hashed device fingerprint, user agent, scan result, QR status at scan time, optional authenticated user id, and optional consented GPS. The current API path does not store raw IP.

`scan_risk_events` stores anti-clone rule hits such as `SCAN_FREQUENCY_ANOMALY`.

Anti-clone risk events include:

- `qr_code_id`: QR-level lookup for risk investigations
- `dedupe_key`: unique key such as `SCAN_FREQUENCY:{qrCodeId}:{windowStart}`

Important scan indexes:

- `scan_logs(qr_code_id, created_at)`
- `scan_logs(ip_hash)`
- `scan_logs(device_fingerprint_hash)`
- `scan_risk_events(qr_code_id, created_at)`

## Commerce

- `orders`
- `order_items`
- `payments`
- `escrow_states`
- `shipments`
- `affiliates`
- `referral_links`
- `affiliate_commissions`

## Operations

- `audit_logs`
- `admin_action_logs`
- `webhook_events`
- `notifications`

Audit logs are append-only at the application service and repository layer. The repository exposes only create and find operations.

Important audit indexes:

- `audit_logs(entity_type, entity_id, created_at)`
- `audit_logs(actor_id)`

Recommended SQL trigger for a future hardening migration:

```sql
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs are append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update
BEFORE UPDATE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TRIGGER audit_logs_no_delete
BEFORE DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
```
