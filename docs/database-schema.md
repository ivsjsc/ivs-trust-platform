# Database Schema

The initial Prisma schema is in `prisma/schema.prisma` and targets PostgreSQL.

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

Audit logs are append-only at the application service layer. Database-level immutability triggers can be added in a later migration when operational policy is finalized.
