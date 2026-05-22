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

## Scanning And Risk

- `scan_logs`
- `scan_devices`
- `scan_locations`
- `scan_risk_events`
- `fraud_events`
- `fraud_rules`
- `fraud_cases`

Scan logs store only fields needed for verification auditability: timestamp, IP, user agent, optional authenticated user id, and optional consented GPS.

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
