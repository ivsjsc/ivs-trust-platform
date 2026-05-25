# Phase 3B Smoke Seller Bootstrap Plan

Date/time: 2026-05-25 12:07 Asia/Saigon

## Objective

Create a controlled, auditable, idempotent path to prepare exactly one production SELLER smoke identity for later RBAC verification:

`GET https://api.acfmart.vn/v1/admin/qr/dashboard`

Expected with a SELLER Firebase ID token: HTTP 403.

Production bootstrap execution status: NOT RUN.

Production mutation status: NO.

## Schema And Service Findings

User roles are represented by:

- `users`
- `roles`
- `user_roles`

SELLER assignment is a `user_roles` row linking the target `users.id` to `roles.code = SELLER`.

Seller ownership is represented by `sellers.owner_user_id`. The auth resolver later resolves the active seller with:

- `ownerUserId = user.id`
- `seller.status = ACTIVE`

Seller profile linkage is represented by `seller_profiles.seller_id`, which is unique. The only required profile field in schema is `seller_id`; all business profile fields are nullable. The bootstrap still writes a controlled smoke profile with:

- `sellerType = SMOKE_TEST`
- `legalName = display name`
- `countryCode = VN`
- `contactEmail = smoke seller email`
- metadata marking the script and purpose

Audit support exists through `audit_logs`. The bootstrap writes one `SMOKE_SELLER_BOOTSTRAP` audit record per smoke seller when missing, and does not create repeated audit rows on rerun.

Existing idempotent path before this change: `prisma/seed-bootstrap.ts` seeds roles and can bootstrap OWNER only. No existing SELLER smoke bootstrap path was present.

Seller registration remains authenticated via `POST /v1/sellers/register`; no public registration or RBAC guard changes were made.

## Files Changed

- `prisma/smoke-seller-bootstrap.ts`
- `prisma/seed-smoke-seller.ts`
- `prisma/smoke-seller-bootstrap.spec.ts`
- `PHASE_3B_SMOKE_SELLER_BOOTSTRAP_PLAN.md`

## Script Commands

Dry-run command:

```powershell
$env:DATABASE_URL='<production DATABASE_URL from Secret Manager; do not print>'
$env:SMOKE_SELLER_EMAIL='<smoke-seller-email>'
$env:SMOKE_SELLER_FIREBASE_UID='<smoke-seller-firebase-uid>'
$env:SMOKE_SELLER_DISPLAY_NAME='QRVerified Smoke Seller'
$env:SMOKE_SELLER_DRY_RUN='true'
npx tsx prisma/seed-smoke-seller.ts
```

Real run command, after operator approval and successful dry-run review:

```powershell
$env:DATABASE_URL='<production DATABASE_URL from Secret Manager; do not print>'
$env:SMOKE_SELLER_EMAIL='<same smoke seller email used in dry-run>'
$env:SMOKE_SELLER_FIREBASE_UID='<same smoke seller Firebase UID used in dry-run>'
$env:SMOKE_SELLER_DISPLAY_NAME='QRVerified Smoke Seller'
$env:SMOKE_SELLER_DRY_RUN='false'
npx tsx prisma/seed-smoke-seller.ts
```

The script output redacts the email and prints only the Firebase UID suffix.

## Safety Checks

The script refuses to run if:

- `SMOKE_SELLER_EMAIL` is missing or invalid
- `SMOKE_SELLER_FIREBASE_UID` is missing
- target email and Firebase UID map to different platform users
- target email is already bound to a different Firebase UID
- target Firebase UID is already bound to a different email
- target user already has `OWNER` or `ADMIN`
- target user has any unexpected non-SELLER role
- target user is not `ACTIVE`
- user role rows point to missing role records
- smoke seller code is already linked to another user
- target user already owns a non-smoke seller
- target user owns multiple sellers
- existing smoke seller is not `ACTIVE`

The script never deletes records, never assigns OWNER/ADMIN, never changes Cloud Run, never changes RBAC guards, and never makes seller registration public.

## Idempotency Behavior

First real run creates or updates exactly one target user, assigns exactly the SELLER role, creates one controlled smoke seller, creates or updates one seller profile, and writes one audit log if missing.

Repeated real runs do not duplicate:

- user
- SELLER role assignment
- seller
- seller profile
- audit log

If nothing needs changing, the result is `NOOP`.

## Verification

Focused helper tests:

- `npx jest prisma/smoke-seller-bootstrap.spec.ts --runInBand`
- Result: PASS, 5 tests passed

Required gates:

- `npm run prisma:generate`: PASS
- `npm run build`: PASS
- `npm test` with current local `.env`: FAIL because the DB e2e suite attempted to connect to unavailable `localhost:15432`
- Safe test run with `DATABASE_URL=postgresql://skip:skip@localhost:5432/skip npm test`: PASS, 16 suites passed, 1 DB-destructive suite skipped, 67 tests passed, 11 skipped

The skipped suite is the existing Phase 2 DB e2e suite. It should only be run against an intentional disposable test database because it calls destructive cleanup helpers.

## Production Status

- Backend deploy: NO
- Frontend deploy: NO
- Production migration: NO
- Production DB mutation: NO
- Cloud Run change: NO
- Firebase token printed: NO
- Firebase custom/refresh token printed: NO
- Service account JSON/private key printed: NO
- DB URL/password printed: NO
- Insecure auth headers used: NO

## Recommendation

Before the real production run, an operator should approve:

1. the exact smoke seller Firebase Auth user and confirm it is enabled;
2. the dry-run output for the same email and Firebase UID;
3. the secure production `DATABASE_URL` injection method;
4. the planned follow-up browser-login token smoke.

After the approved real run, obtain the SELLER Firebase ID token from a real browser login session, do not print it, and verify `GET /v1/admin/qr/dashboard` returns HTTP 403.
