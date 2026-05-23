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
- `seller_documents`

## Product

- `products`
- `product_skus`
- `product_batches`
- `product_serials`

## Moderation

- `moderation_cases`
- `moderation_steps`
- `moderation_decisions`

## QRVerified

- `qr_batches`
- `qr_codes`
- `qr_status_logs`
- `qr_print_jobs`

`qr_codes` stores HMAC metadata such as `payload_version`, `hmac_kid`, and `signature`, but never stores HMAC secrets.

`public_code` and `serial_no` are unique. QR status values match the QR Core lifecycle:

`CREATED -> PENDING_PRINT -> PRINTED -> ACTIVATED -> GENUINE`

Risk and terminal states include `SUSPECT`, `INVALID`, `VOIDED`, `EXPIRED`, `LOCKED`, and `RECALLED`.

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
